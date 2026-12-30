// Copyright 2013 The Gorilla WebSocket Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.

package api

import "sync"

// Hub maintains the set of active clients and broadcasts messages to the
// clients.
type Hub struct {
	// Registered clients.
	clients map[*Client]bool

	// Inbound messages from the clients.
	broadcast chan []byte

	// Register requests from the clients.
	register chan *Client

	// Unregister requests from clients.
	unregister chan *Client

	// Closed by Stop to end run and release pending senders.
	done     chan struct{}
	stopOnce sync.Once
}

func NewHub() *Hub {
	return &Hub{
		broadcast:  make(chan []byte),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		done:       make(chan struct{}),
		clients:    make(map[*Client]bool),
	}
}

// Broadcast sends a message to every client, or drops it if the hub has stopped.
func (h *Hub) Broadcast(message []byte) {
	select {
	case h.broadcast <- message:
	case <-h.done:
	}
}

// Register adds a client to the hub, or does nothing if the hub has stopped.
func (h *Hub) Register(client *Client) {
	select {
	case h.register <- client:
		if client != nil && client.hubs != nil {
			client.hubs[h] = true
		}
	case <-h.done:
	}
}

// Unregister removes a client from the hub, or does nothing if the hub has stopped.
func (h *Hub) Unregister(client *Client) {
	select {
	case h.unregister <- client:
	case <-h.done:
	}
}

// Stop disconnects all clients and ends run. It is safe to call more than once.
func (h *Hub) Stop() {
	h.stopOnce.Do(func() { close(h.done) })
}

func (h *Hub) stopped() bool {
	select {
	case <-h.done:
		return true
	default:
		return false
	}
}

func (h *Hub) run() {
	defer func() {
		for client := range h.clients {
			if client != nil && client.conn != nil {
				client.conn.Close()
			}
		}
	}()
	for {
		select {
		case client := <-h.register:
			if client == nil {
				continue
			}
			h.clients[client] = true
		case client := <-h.unregister:
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
			}
		case message := <-h.broadcast:
			for client := range h.clients {
				if client == nil {
					delete(h.clients, client)
					continue
				}
				select {
				case client.send <- message:
				default:
					delete(h.clients, client)
				}
			}
		case <-h.done:
			return
		}
	}
}
