package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

type Event struct {
	// When the message arrived, because events can wait for their turn
	received time.Time

	// Main decider in function
	Action string `json:"action"`

	// supplemental fields
	File         string  `json:"file"`
	Lang         string  `json:"lang"`
	Data         any     `json:"data"`
	LogoData     string  `json:"logoData"`
	AudioData    string  `json:"audioData"`
	Room         string  `json:"room"`
	Name         string  `json:"name"`
	Host         bool    `json:"host"`
	ID           string  `json:"id"`
	HostPassword string  `json:"hostPassword"`
	Session      string  `json:"session"`
	Team         *int    `json:"team"`
	MimeType     string  `json:"mimetype"`
	Avatar       *avatar `json:"avatar"`
	Change       string  `json:"change"`
}

type ActionFunc func(*Client, *Event) GameError

// Actions can be done by player and host
var recieveActions = map[string]ActionFunc{
	"buzz":              Buzz,
	"change_lang":       ChangeLanguage,
	"game_window":       GameWindow,
	"get_back_in":       GetBackIn,
	"host_room":         HostRoom,
	"join_room":         JoinRoom,
	"pong":              Pong,
	"quit":              Quit,
	"registerbuzz":      RegisterBuzzer,
	"registerspectator": RegisterSpectator,
	"set_avatar":        SetAvatar,
	"unknown":           SendUnknown,
}

// Actions that require a host password
var hostRecieveActions = map[string]ActionFunc{
	"del_logo_upload":        DeleteLogoUpload,
	"del_title_music_upload": DeleteTitleMusicUpload,
	"logo_upload":            LogoUpload,
	"title_music_upload":     TitleMusicUpload,
	"register_buzzer_screen": RegisterBuzzerScreen,
	"buzzer_screen_buzz":     BuzzerScreenBuzz,
	"load_game":              LoadGame,
	"clearbuzzers":           ClearBuzzers,
	"data":                   NewData,
}

func parseEvent(message []byte) (*Event, error) {
	var event *Event
	err := json.Unmarshal(message, &event)
	if err != nil {
		return nil, err
	}
	// JSON null decodes to a nil event without an error
	if event == nil {
		return nil, errors.New("event is null")
	}
	return event, nil
}

func EventPipe(client *Client, message []byte) GameError {
	received := time.Now()
	event, err := parseEvent(message)
	if err != nil {
		return GameError{code: PARSE_ERROR, message: fmt.Sprint(err)}
	}
	event.received = received
	if event.Action != "" {
		code := event.Room
		switch event.Action {
		case "get_back_in", "game_window":
			code, _, _ = strings.Cut(event.Session, ":")
		}
		defer lockRoom(client, code)()
		switch event.Action {
		case "pong", "buzz", "get_back_in", "game_window":
		default:
			setTick(client, event)
		}
		action, ok := recieveActions[event.Action]
		if ok {
			return action(client, event)
		}
		action, ok = hostRecieveActions[event.Action]
		if ok {
			return HostPasswordHandler(client, event, action)
		}
		// Catch all for generic messages coming from admin
		return recieveActions["unknown"](client, event)
	}
	return GameError{}
}
