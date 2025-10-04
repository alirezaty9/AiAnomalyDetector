// AI Image Processing Service - Real API Only
// Connects to the /api/detect-anomaly endpoint

class AIImageService {
  constructor() {
    this.apiUrl = 'http://192.168.88.69:8000'; // Default API URL
  }

  // Set the API URL
  setApiUrl(url) {
    this.apiUrl = url;
  }

  // Convert file to base64
  async fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
    });
  }

  // Process images using the real /api/detect-anomaly endpoint
  async processImages(referenceImages, testImage, options = {}) {
    const {
      sensitivity = 'medium',
      threshold = 0.5
    } = options;

    try {
      const requestBody = {
        reference_images: referenceImages,
        test_image: testImage,
        sensitivity,
        threshold
      };

      // Log payload size for debugging
      const payloadSize = JSON.stringify(requestBody).length;
      const payloadSizeMB = (payloadSize / (1024 * 1024)).toFixed(2);
      console.log(`📦 Payload size: ${payloadSizeMB} MB (${referenceImages.length} reference images)`);

      // Log individual image sizes
      referenceImages.forEach((img, i) => {
        const imgSize = ((img.length || 0) / 1024).toFixed(2);
        console.log(`  - Reference ${i + 1}: ${imgSize} KB`);
      });
      const testImgSize = ((testImage.length || 0) / 1024).toFixed(2);
      console.log(`  - Test image: ${testImgSize} KB`);

      let response;

      // Use Electron fetch if available (avoids CORS issues)
      if (window.electronFetch) {
        console.log('Using Electron fetch to avoid CORS...');
        response = await window.electronFetch(`${this.apiUrl}/api/detect-anomaly`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody)
        });
      } else {
        // Fallback to regular fetch
        console.log('Using regular fetch...');
        response = await fetch(`${this.apiUrl}/api/detect-anomaly`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody)
        });
      }

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch (e) {
          errorData = await response.text();
        }
        console.error('❌ Backend error details:', {
          status: response.status,
          statusText: response.statusText,
          error: errorData
        });
        throw new Error(`Server error: ${response.status} - ${JSON.stringify(errorData)}`);
      }

      const result = await response.json();

      // Add any additional fields for compatibility
      return {
        ...result,
        confidence: result.metadata?.confidence || (1 - Math.abs(result.anomaly_score - 0.5) * 2),
        anomaly_regions: result.metadata?.anomaly_regions || [],
        similarity_scores: result.metadata?.similarity_scores || []
      };
    } catch (error) {
      console.error('API error:', error);

      // Provide helpful error message for CORS
      if (error.message.includes('Failed to fetch') || error.message.includes('CORS')) {
        throw new Error('Connection failed. This might be a CORS issue. Make sure your API server allows requests from this origin, or check if the server is running.');
      }

      throw error;
    }
  }

  // Check API health
  async checkHealth() {
    try {
      const testFetch = window.electronFetch || fetch;
      const response = await testFetch(`${this.apiUrl}/api/health`);

      if (response.ok) {
        return await response.json();
      }

      throw new Error(`Health check failed: ${response.status}`);
    } catch (error) {
      console.error('Health check error:', error);
      throw error;
    }
  }

  // Validate image format
  validateImage(imageData) {
    if (!imageData) {
      return { valid: false, error: 'No image data provided' };
    }

    // Check if it's a valid base64 image
    const base64Regex = /^data:image\/(png|jpg|jpeg|gif|bmp|webp);base64,/;
    if (!base64Regex.test(imageData)) {
      return { valid: false, error: 'Invalid image format. Expected base64 encoded image.' };
    }

    return { valid: true };
  }

  // Batch process multiple test images
  async batchProcess(referenceImages, testImages, options = {}) {
    const results = [];

    for (const testImage of testImages) {
      const result = await this.processImages(referenceImages, testImage, options);
      results.push(result);
    }

    return results;
  }

  // Calculate statistics from batch results
  calculateBatchStatistics(results) {
    const anomalyScores = results.map(r => r.anomaly_score);
    const anomalyCount = results.filter(r => r.is_anomaly).length;

    return {
      total_processed: results.length,
      anomaly_count: anomalyCount,
      normal_count: results.length - anomalyCount,
      average_score: (anomalyScores.reduce((a, b) => a + b, 0) / anomalyScores.length).toFixed(3),
      max_score: Math.max(...anomalyScores).toFixed(3),
      min_score: Math.min(...anomalyScores).toFixed(3),
      anomaly_rate: ((anomalyCount / results.length) * 100).toFixed(1) + '%'
    };
  }
}

// Create and export singleton instance
const aiImageService = new AIImageService();
export default aiImageService;