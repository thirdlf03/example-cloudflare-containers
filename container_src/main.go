package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
)

func main() {
	// Set Gin to release mode for production-like behavior
	gin.SetMode(gin.ReleaseMode)
	
	// Create a new Gin router
	router := gin.New()
	router.Use(gin.Logger())
	router.Use(gin.Recovery())

	// Create WebSocket hub and run it
	hub := newHub()
	go hub.run()

	// API endpoints
	router.GET("/api/widgets", func(c *gin.Context) {
		widgets := []map[string]interface{}{
			{"id": 1, "name": "Widget A"},
			{"id": 2, "name": "Sprocket B"},
			{"id": 3, "name": "Gear C"},
		}
		c.Header("Access-Control-Allow-Origin", "*")
		c.JSON(http.StatusOK, widgets)
	})

	// WebSocket endpoint
	router.GET("/ws/chat", func(c *gin.Context) {
		serveWS(hub, c.Writer, c.Request)
	})

	// Health check endpoint
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status": "healthy",
			"time":   time.Now(),
		})
	})

	// Image processing endpoints
	router.POST("/api/image/upload", handleImageUpload)
	router.GET("/api/image/info", handleImageInfo)

	// CORS middleware for all routes
	router.Use(func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
		
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		
		c.Next()
	})

	// Listen for SIGINT and SIGTERM
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	server := &http.Server{
		Addr:    ":8080",
		Handler: router,
	}

	go func() {
		log.Printf("Server listening on %s\n", server.Addr)
		log.Printf("WebSocket endpoint: ws://localhost:8080/ws/chat")
		log.Printf("REST API endpoint: http://localhost:8080/api/widgets")
		log.Printf("Image upload endpoint: http://localhost:8080/api/image/upload")
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()

	// Wait to receive a signal
	sig := <-stop

	log.Printf("Received signal (%s), shutting down server...", sig)

	// Give the server 5 seconds to shutdown
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		log.Fatal(err)
	}

	log.Println("Server shutdown successfully")
}