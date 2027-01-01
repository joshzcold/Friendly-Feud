// Copyright 2013 The Gorilla WebSocket Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.

package api

import (
	"bytes"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	// Time allowed to write a message to the peer.
	writeWait = 10 * time.Second

	// Time allowed to read the next pong message from the peer.
	pongWait = 60 * time.Second

	// Send pings to peer with this period. Must be less than pongWait.
	pingPeriod = (pongWait * 9) / 10

	// Maximum message size allowed from peer.
	maxMessageSize = 5120 * 1024 // 5 MB
)

var (
	newline = []byte{'\n'}
	space   = []byte{' '}
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin:     CheckOrigin,
}

// CheckOrigin reports whether ALLOWED_ORIGINS permits a websocket request.
func CheckOrigin(r *http.Request) bool {
	allowedOriginsEnv := os.Getenv("ALLOWED_ORIGINS")

	if allowedOriginsEnv == "" || allowedOriginsEnv == "*" {
		return true
	}

	// Split the environment variable by comma to get a list of allowed origins
	allowedOrigins := strings.Split(allowedOriginsEnv, ",")
	origin := r.Header.Get("Origin")

	if origin == "" {
		// No origin header, likely same-origin request
		return true
	}

	// Check if the request origin is in the list of allowed origins
	for _, allowedOrigin := range allowedOrigins {
		if strings.TrimSpace(allowedOrigin) == origin {
			return true
		}
	}

	// Otherwise reject the connection
	return false
}

// Client is a middleman between the websocket connection and the hub.
type Client struct {
	// The websocket connection.
	conn *websocket.Conn

	// Buffered channel of outbound messages.
	send chan []byte

	// Stop the goroutine
	stop chan bool

	// Closed when the connection has ended, so nothing keeps waiting for this client.
	gone     chan struct{}
	goneOnce sync.Once

	// Hubs this client was registered with. Only its own readPump goroutine uses them.
	hubs map[*Hub]bool
}

func newClient(conn *websocket.Conn) *Client {
	return &Client{
		conn: conn,
		send: make(chan []byte, 256),
		stop: make(chan bool),
		gone: make(chan struct{}),
		hubs: make(map[*Hub]bool),
	}
}

// deliver queues a message, or drops it if the client has disconnected.
func (c *Client) deliver(message []byte) {
	select {
	case c.send <- message:
	case <-c.gone:
	}
}

// halt stops one of the client's goroutines, unless they have already ended with the connection.
func (c *Client) halt() {
	select {
	case c.stop <- true:
	case <-c.gone:
	}
}

func (c *Client) disconnected() {
	c.goneOnce.Do(func() { close(c.gone) })
	// Not inside Do: a join can still be handled after writePump ends, and readPump calls this last.
	activePlayers.Delete(c)
}

// readPump pumps messages from the websocket connection to the hub.
//
// The application runs readPump in a per-connection goroutine. The application
// ensures that there is at most one reader on a connection by executing all
// reads from this goroutine.
func (c *Client) readPump() {
	defer func() {
		c.conn.Close()
		c.disconnected()
		for hub := range c.hubs {
			hub.Unregister(c)
		}
	}()
	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(pongWait))
	c.conn.SetPongHandler(func(string) error { c.conn.SetReadDeadline(time.Now().Add(pongWait)); return nil })
	for {
		_, message, err := c.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("client read error: %v", err)
			}
			break
		}
		message = bytes.TrimSpace(bytes.Replace(message, newline, space, -1))
		gameErr := EventPipe(c, message)
		if gameErr.code != "" {
			errorMessage, err := NewSendError(gameErr)
			if err != nil {
				c.deliver([]byte(fmt.Sprint(err)))
				return
			}
			c.deliver(errorMessage)
		}
	}
}

// writePump pumps messages from the hub to the websocket connection.
//
// A goroutine running writePump is started for each connection. The
// application ensures that there is at most one writer to a connection by
// executing all writes from this goroutine.
func (c *Client) writePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.conn.Close()
		c.disconnected()
	}()
	for {
		select {
		case message, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				// The hub closed the channel.
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			w, err := c.conn.NextWriter(websocket.TextMessage)
			if err != nil {
				return
			}
			w.Write(message)
			if err := w.Close(); err != nil {
				return
			}
		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		case <-c.stop:
			return
		case <-c.gone:
			return
		}
	}
}

// ServeWs handles websocket requests from the peer.
func ServeWs(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println(err)
		return
	}
	client := newClient(conn)
	// Allow collection of memory referenced by the caller by doing all work in
	// new goroutines.
	go client.writePump()
	go client.readPump()
}
