// Image Upload and Resize Client
class ImageProcessor {
    constructor() {
        this.selectedFile = null;
        
        this.elements = {
            uploadArea: document.getElementById('uploadArea'),
            fileInput: document.getElementById('fileInput'),
            processButton: document.getElementById('processButton'),
            widthInput: document.getElementById('widthInput'),
            heightInput: document.getElementById('heightInput'),
            qualityInput: document.getElementById('qualityInput'),
            loading: document.getElementById('loading'),
            errorMessage: document.getElementById('errorMessage'),
            resultSection: document.getElementById('resultSection'),
            originalSize: document.getElementById('originalSize'),
            newSize: document.getElementById('newSize'),
            dimensions: document.getElementById('dimensions'),
            processTime: document.getElementById('processTime'),
            resultImage: document.getElementById('resultImage')
        };
        
        this.init();
        this.fetchInfo();
    }
    
    init() {
        // Upload area click handler
        this.elements.uploadArea.addEventListener('click', () => {
            this.elements.fileInput.click();
        });
        
        // File input change handler
        this.elements.fileInput.addEventListener('change', (e) => {
            this.handleFileSelect(e.target.files[0]);
        });
        
        // Drag and drop handlers
        this.elements.uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.elements.uploadArea.classList.add('dragover');
        });
        
        this.elements.uploadArea.addEventListener('dragleave', (e) => {
            e.preventDefault();
            this.elements.uploadArea.classList.remove('dragover');
        });
        
        this.elements.uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            this.elements.uploadArea.classList.remove('dragover');
            
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFileSelect(files[0]);
            }
        });
        
        // Process button handler
        this.elements.processButton.addEventListener('click', () => {
            this.processImage();
        });
        
        // Input validation
        ['widthInput', 'heightInput', 'qualityInput'].forEach(id => {
            this.elements[id].addEventListener('input', (e) => {
                this.validateInput(e.target);
            });
        });
    }
    
    async fetchInfo() {
        try {
            const response = await fetch('/api/image/info');
            if (response.ok) {
                const info = await response.json();
                console.log('Container info:', info);
            }
        } catch (error) {
            console.error('Failed to fetch container info:', error);
        }
    }
    
    handleFileSelect(file) {
        if (!file) return;
        
        // Validate file type
        const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/bmp'];
        if (!validTypes.includes(file.type)) {
            this.showError('Please select a valid image file (JPEG, PNG, GIF, or BMP)');
            return;
        }
        
        // Validate file size (10MB max)
        const maxSize = 10 * 1024 * 1024; // 10MB
        if (file.size > maxSize) {
            this.showError('File size must be less than 10MB');
            return;
        }
        
        this.selectedFile = file;
        this.elements.processButton.disabled = false;
        
        // Update upload area text
        const uploadText = this.elements.uploadArea.querySelector('.upload-text');
        uploadText.textContent = `Selected: ${file.name} (${this.formatFileSize(file.size)})`;
        
        // Preview image
        const reader = new FileReader();
        reader.onload = (e) => {
            console.log('Image loaded, ready to process');
        };
        reader.readAsDataURL(file);
        
        this.hideError();
    }
    
    async processImage() {
        if (!this.selectedFile) return;
        
        const formData = new FormData();
        formData.append('image', this.selectedFile);
        formData.append('width', this.elements.widthInput.value);
        formData.append('height', this.elements.heightInput.value);
        formData.append('quality', this.elements.qualityInput.value);
        
        this.showLoading();
        this.hideError();
        this.hideResult();
        
        try {
            const response = await fetch('/api/image/upload', {
                method: 'POST',
                body: formData
            });
            
            const result = await response.json();
            
            if (response.ok && result.success) {
                this.showResult(result);
            } else {
                this.showError(result.message || 'Failed to process image');
            }
        } catch (error) {
            console.error('Error processing image:', error);
            this.showError('Network error. Please try again.');
        } finally {
            this.hideLoading();
        }
    }
    
    showResult(data) {
        this.elements.originalSize.textContent = data.originalSize;
        this.elements.newSize.textContent = data.resizedSize;
        this.elements.dimensions.textContent = `${data.width} × ${data.height}`;
        this.elements.processTime.textContent = data.processTime;
        this.elements.resultImage.src = data.base64;
        
        this.elements.resultSection.classList.add('active');
        
        // Scroll to result
        this.elements.resultSection.scrollIntoView({ behavior: 'smooth' });
    }
    
    hideResult() {
        this.elements.resultSection.classList.remove('active');
    }
    
    showLoading() {
        this.elements.loading.classList.add('active');
        this.elements.processButton.disabled = true;
    }
    
    hideLoading() {
        this.elements.loading.classList.remove('active');
        this.elements.processButton.disabled = false;
    }
    
    showError(message) {
        this.elements.errorMessage.textContent = message;
        this.elements.errorMessage.classList.add('active');
    }
    
    hideError() {
        this.elements.errorMessage.classList.remove('active');
    }
    
    validateInput(input) {
        const value = parseInt(input.value);
        const min = parseInt(input.min);
        const max = parseInt(input.max);
        
        if (value < min) {
            input.value = min;
        } else if (value > max) {
            input.value = max;
        }
    }
    
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new ImageProcessor();
});