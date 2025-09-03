package main

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"image"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/disintegration/imaging"
	"github.com/gin-gonic/gin"
)

// ImageResponse represents the response for image operations
type ImageResponse struct {
	Success      bool   `json:"success"`
	Message      string `json:"message"`
	OriginalSize string `json:"originalSize,omitempty"`
	ResizedSize  string `json:"resizedSize,omitempty"`
	Width        int    `json:"width,omitempty"`
	Height       int    `json:"height,omitempty"`
	Format       string `json:"format,omitempty"`
	Base64       string `json:"base64,omitempty"`
	ProcessTime  string `json:"processTime,omitempty"`
}

// formatFileSize formats bytes to human readable string
func formatFileSize(bytes int64) string {
	const unit = 1024
	if bytes < unit {
		return fmt.Sprintf("%d B", bytes)
	}
	div, exp := int64(unit), 0
	for n := bytes / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %ciB", float64(bytes)/float64(div), "KMGTPE"[exp])
}

// handleImageUpload handles image upload and resize
func handleImageUpload(c *gin.Context) {
	startTime := time.Now()
	
	// Parse multipart form (limit to 10MB)
	err := c.Request.ParseMultipartForm(10 << 20)
	if err != nil {
		c.JSON(http.StatusBadRequest, ImageResponse{
			Success: false,
			Message: "Failed to parse form data",
		})
		return
	}

	// Get uploaded file
	file, header, err := c.Request.FormFile("image")
	if err != nil {
		c.JSON(http.StatusBadRequest, ImageResponse{
			Success: false,
			Message: "No image file provided",
		})
		return
	}
	defer file.Close()

	// Get resize parameters
	widthStr := c.DefaultPostForm("width", "800")
	heightStr := c.DefaultPostForm("height", "0")
	quality := c.DefaultPostForm("quality", "80")
	
	targetWidth, _ := strconv.Atoi(widthStr)
	targetHeight, _ := strconv.Atoi(heightStr)
	jpegQuality, _ := strconv.Atoi(quality)

	// Save original file to /tmp
	tempFile := filepath.Join("/tmp", fmt.Sprintf("upload_%d_%s", time.Now().Unix(), header.Filename))
	outFile, err := os.Create(tempFile)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ImageResponse{
			Success: false,
			Message: "Failed to create temp file",
		})
		return
	}
	defer os.Remove(tempFile) // Clean up temp file
	defer outFile.Close()

	// Copy uploaded file to temp location
	originalSize, err := io.Copy(outFile, file)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ImageResponse{
			Success: false,
			Message: "Failed to save uploaded file",
		})
		return
	}

	// Open and decode image
	img, err := imaging.Open(tempFile)
	if err != nil {
		c.JSON(http.StatusBadRequest, ImageResponse{
			Success: false,
			Message: "Failed to decode image. Please upload a valid image file",
		})
		return
	}

	// Get original dimensions
	bounds := img.Bounds()
	originalWidth := bounds.Dx()
	originalHeight := bounds.Dy()

	log.Printf("Processing image: %s (Original: %dx%d, Size: %s)", 
		header.Filename, originalWidth, originalHeight, formatFileSize(originalSize))

	// Resize image
	var resized image.Image
	if targetHeight == 0 {
		// Preserve aspect ratio - resize by width only
		resized = imaging.Resize(img, targetWidth, 0, imaging.Lanczos)
	} else if targetWidth == 0 {
		// Preserve aspect ratio - resize by height only
		resized = imaging.Resize(img, 0, targetHeight, imaging.Lanczos)
	} else {
		// Resize to exact dimensions (may distort)
		resized = imaging.Resize(img, targetWidth, targetHeight, imaging.Lanczos)
	}

	// Encode resized image to buffer
	var buf bytes.Buffer
	format := imaging.JPEG
	
	// Detect format from original file
	ext := filepath.Ext(header.Filename)
	switch ext {
	case ".png":
		format = imaging.PNG
		err = imaging.Encode(&buf, resized, format)
	case ".gif":
		format = imaging.GIF
		err = imaging.Encode(&buf, resized, format)
	case ".bmp":
		format = imaging.BMP
		err = imaging.Encode(&buf, resized, format)
	default:
		// Default to JPEG with quality setting
		err = imaging.Encode(&buf, resized, imaging.JPEG, imaging.JPEGQuality(jpegQuality))
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, ImageResponse{
			Success: false,
			Message: "Failed to encode resized image",
		})
		return
	}

	// Get resized dimensions
	resizedBounds := resized.Bounds()
	newWidth := resizedBounds.Dx()
	newHeight := resizedBounds.Dy()

	// Convert to base64 for response
	base64Str := base64.StdEncoding.EncodeToString(buf.Bytes())
	
	// Calculate process time
	processTime := time.Since(startTime)

	log.Printf("Image processed successfully: %dx%d -> %dx%d (Size: %s -> %s, Time: %v)",
		originalWidth, originalHeight, newWidth, newHeight,
		formatFileSize(originalSize), formatFileSize(int64(buf.Len())),
		processTime)

	// Send response
	c.JSON(http.StatusOK, ImageResponse{
		Success:      true,
		Message:      "Image resized successfully",
		OriginalSize: formatFileSize(originalSize),
		ResizedSize:  formatFileSize(int64(buf.Len())),
		Width:        newWidth,
		Height:       newHeight,
		Format:       ext,
		Base64:       fmt.Sprintf("data:image/%s;base64,%s", ext[1:], base64Str),
		ProcessTime:  processTime.String(),
	})
}

// handleImageInfo returns information about the /tmp directory and Container environment
func handleImageInfo(c *gin.Context) {
	// Get /tmp directory info
	tmpInfo, err := os.Stat("/tmp")
	var tmpDetails string
	if err != nil {
		tmpDetails = "Unable to access /tmp directory"
	} else {
		tmpDetails = fmt.Sprintf("Exists: yes, Writable: %v", tmpInfo.Mode().IsDir())
	}

	// List files in /tmp (if any)
	var tmpFiles []string
	files, err := os.ReadDir("/tmp")
	if err == nil {
		for _, file := range files {
			info, _ := file.Info()
			tmpFiles = append(tmpFiles, fmt.Sprintf("%s (%s)", file.Name(), formatFileSize(info.Size())))
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"containerInfo": gin.H{
			"platform":    "Cloudflare Workers Container",
			"goVersion":   "1.24.3",
			"tmpDir":      tmpDetails,
			"tmpFiles":    tmpFiles,
			"maxFileSize": "10MB",
			"features": []string{
				"Image resize",
				"Format conversion",
				"Quality adjustment",
				"Aspect ratio preservation",
			},
		},
		"supportedFormats": []string{"JPEG", "PNG", "GIF", "BMP"},
		"endpoints": gin.H{
			"upload": "/api/image/upload",
			"info":   "/api/image/info",
		},
	})
}