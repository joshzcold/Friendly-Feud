package main

import (
	"encoding/json"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/joshzcold/Cold-Friendly-Feud/api"
	"github.com/joshzcold/Cold-Friendly-Feud/party"
)

var cfg = struct {
	addr               string
	store              string
	roomTimeoutSeconds int64
	allowedOrigins     string
}{
	addr:               ":8080",
	store:              "memory",
	roomTimeoutSeconds: 86400,
	allowedOrigins:     "*",
}

func flags() {
	flag.StringVar(&cfg.addr, "listen_address", cfg.addr, "Address for server to bind to.")
	flag.StringVar(&cfg.store, "game_store", cfg.store, "Choice of storage medium of the game")
	flag.Int64Var(&cfg.roomTimeoutSeconds, "room_timeout_seconds", cfg.roomTimeoutSeconds, "Seconds before inactive rooms are cleaned up")
	flag.StringVar(&cfg.allowedOrigins, "allowed_origins", cfg.allowedOrigins, "Comma-separated list of allowed origins for WebSocket connections or * for all")
	flag.Parse()

	if envAddr := os.Getenv("LISTEN_ADDRESS"); envAddr != "" {
		cfg.addr = envAddr
	}

	if envGameStore := os.Getenv("GAME_STORE"); envGameStore != "" {
		cfg.store = envGameStore
	}

	if envTimeout := os.Getenv("ROOM_TIMEOUT_SECONDS"); envTimeout != "" {
		if timeout, err := strconv.ParseInt(envTimeout, 10, 64); err == nil {
			cfg.roomTimeoutSeconds = timeout
		}
	}

	if envOrigins := os.Getenv("ALLOWED_ORIGINS"); envOrigins != "" {
		cfg.allowedOrigins = envOrigins
	}
}

func main() {
	flags()
	api.SetConfig(cfg.roomTimeoutSeconds)
	// Set allowed origins for WebSocket connections
	os.Setenv("ALLOWED_ORIGINS", cfg.allowedOrigins)
	err := api.NewGameStore(cfg.store)
	if err != nil {
		log.Panicf("Error: unable initalize store: %s", err)
	}

	http.HandleFunc("/api/ws", func(httpWriter http.ResponseWriter, httpRequest *http.Request) {
		api.ServeWs(httpWriter, httpRequest)
	})

	http.HandleFunc("/api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		status, err := api.HealthTest(cfg.addr)

		if err != nil {
			w.WriteHeader(503)
		} else {
			w.WriteHeader(200)
		}

		json.NewEncoder(w).Encode(status)
	})

	http.HandleFunc("/api/rooms/{roomCode}/logo", func(httpWriter http.ResponseWriter, httpRequest *http.Request) {
		roomCode := httpRequest.PathValue("roomCode")
		api.FetchLogo(httpWriter, roomCode)
	})

	http.HandleFunc("/api/internal/admin/rooms", api.AdminAuthMiddleware(api.AdminRoomsHandler))
	http.HandleFunc("/api/internal/admin/room-creation", api.AdminAuthMiddleware(api.AdminRoomCreationHandler))
	http.HandleFunc("/api/internal/admin/reconnect-rooms", api.AdminAuthMiddleware(api.AdminReconnectRoomsHandler))
	http.HandleFunc("/api/rooms/{roomCode}/title-music", func(httpWriter http.ResponseWriter, httpRequest *http.Request) {
		roomCode := httpRequest.PathValue("roomCode")
		api.FetchTitleMusic(httpWriter, roomCode)
	})
	partyServer := party.NewServer(party.Config{
		RoomTimeout:    time.Duration(cfg.roomTimeoutSeconds) * time.Second,
		CheckOrigin:    api.CheckOrigin,
		CreationPaused: api.RoomCreationPaused,
		CodeTaken:      api.HasRoom,
		DB:             api.SQLiteDB(),
	})
	api.RoomCodeTaken = partyServer.HasRoom
	partyServer.Register(http.DefaultServeMux)
	http.HandleFunc("GET /api/active-players", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(map[string]int{"activePlayers": api.ActivePlayerCount() + partyServer.ActivePlayerCount()})
	})
	go func() {
		stop := make(chan os.Signal, 1)
		signal.Notify(stop, syscall.SIGTERM, syscall.SIGINT)
		<-stop
		partyServer.Save()
		os.Exit(0)
	}()

	log.Printf("Server listening on %s", cfg.addr)
	err = http.ListenAndServe(cfg.addr, nil)
	if err != nil {
		log.Fatal("ListenAndServe: ", err)
	}
}
