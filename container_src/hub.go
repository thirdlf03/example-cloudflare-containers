package main

import (
	"encoding/json"
	"log"
	"time"
)

// Message represents a chat message
type Message struct {
	Username  string    `json:"username"`
	Text      string    `json:"text"`
	Timestamp time.Time `json:"timestamp"`
	Type      string    `json:"type"` // "message", "join", "leave"
}

// Hub maintains the set of active clients and broadcasts messages to the clients
type Hub struct {
	// Registered clients
	clients map[*Client]bool

	// Inbound messages from the clients
	broadcast chan []byte

	// Register requests from the clients
	register chan *Client

	// Unregister requests from clients
	unregister chan *Client
}

func newHub() *Hub {
	return &Hub{
		broadcast:  make(chan []byte),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		clients:    make(map[*Client]bool),
	}
}

func (h *Hub) run() {
	for {
		select {
		case client := <-h.register:
			h.clients[client] = true
			log.Printf("Client %s connected. Total clients: %d", client.username, len(h.clients))
			
			// Notify all clients about new user
			joinMsg := Message{
				Username:  client.username,
				Text:      "joined the chat",
				Timestamp: time.Now(),
				Type:      "join",
			}
			if msgBytes, err := json.Marshal(joinMsg); err == nil {
				for c := range h.clients {
					select {
					case c.send <- msgBytes:
					default:
						close(c.send)
						delete(h.clients, c)
					}
				}
			}

		case client := <-h.unregister:
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				close(client.send)
				log.Printf("Client %s disconnected. Total clients: %d", client.username, len(h.clients))
				
				// Notify all clients about user leaving
				leaveMsg := Message{
					Username:  client.username,
					Text:      "left the chat",
					Timestamp: time.Now(),
					Type:      "leave",
				}
				if msgBytes, err := json.Marshal(leaveMsg); err == nil {
					for c := range h.clients {
						select {
						case c.send <- msgBytes:
						default:
							close(c.send)
							delete(h.clients, c)
						}
					}
				}
			}

		case message := <-h.broadcast:
			for client := range h.clients {
				select {
				case client.send <- message:
				default:
					close(client.send)
					delete(h.clients, client)
				}
			}
		}
	}
}