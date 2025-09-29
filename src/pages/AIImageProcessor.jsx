import React, { useState, useCallback, useRef, useEffect } from 'react';
import aiImageService from '../services/aiImageService';

export default function AIImageProcessor() {
  const [referenceImages, setReferenceImages] = useState([]);
  const [testImage, setTestImage] = useState(null);
  const [processingResult, setProcessingResult] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [sensitivity, setSensitivity] = useState('medium');
  const [threshold, setThreshold] = useState(0.5);
  const [dragOverRef, setDragOverRef] = useState(false);
  const [dragOverTest, setDragOverTest] = useState(false);
  const [apiUrl, setApiUrl] = useState('http://192.168.88.69:8000');
  const [connectionStatus, setConnectionStatus] = useState('unchecked');
  const [uploadProgress, setUploadProgress] = useState(0);

  const referenceInputRef = useRef(null);
  const testInputRef = useRef(null);

  // Check API connection on mount
  useEffect(() => {
    checkApiConnection();
  }, [apiUrl]);

  // Check API connection
  const checkApiConnection = async () => {
    setConnectionStatus('checking');
    try {
      const testFetch = window.electronFetch || fetch;
      const response = await testFetch(`${apiUrl}/api/health`);
      if (response.ok) {
        setConnectionStatus('connected');
      } else {
        setConnectionStatus('error');
      }
    } catch (err) {
      setConnectionStatus('error');
    }
  };

  // Convert file to base64
  const fileToBase64 = useCallback((file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
    });
  }, []);

  // Handle reference images upload
  const handleReferenceImagesUpload = useCallback(async (files) => {
    setError(null);

    const maxImages = 10;
    const filesToProcess = Array.from(files).slice(0, maxImages - referenceImages.length);

    if (files.length > maxImages) {
      setError(`Maximum ${maxImages} reference images allowed. Only first ${maxImages} will be used.`);
    }

    try {
      const newImages = [];
      for (const file of filesToProcess) {
        if (file.type.startsWith('image/')) {
          const base64 = await fileToBase64(file);
          newImages.push({
            id: Date.now() + Math.random(),
            name: file.name,
            data: base64,
            size: file.size,
            preview: URL.createObjectURL(file)
          });
        }
      }

      setReferenceImages(prev => [...prev, ...newImages].slice(0, maxImages));
    } catch (err) {
      setError('Error uploading reference images: ' + err.message);
    }
  }, [referenceImages, fileToBase64]);

  // Handle test image upload
  const handleTestImageUpload = useCallback(async (file) => {
    setError(null);

    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file');
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      setTestImage({
        id: Date.now(),
        name: file.name,
        data: base64,
        size: file.size,
        preview: URL.createObjectURL(file)
      });
      setProcessingResult(null);
    } catch (err) {
      setError('Error uploading test image: ' + err.message);
    }
  }, [fileToBase64]);

  // Remove reference image
  const removeReferenceImage = useCallback((id) => {
    setReferenceImages(prev => prev.filter(img => img.id !== id));
  }, []);

  // Clear all reference images
  const clearReferenceImages = useCallback(() => {
    setReferenceImages([]);
    setProcessingResult(null);
  }, []);

  // Clear test image
  const clearTestImage = useCallback(() => {
    setTestImage(null);
    setProcessingResult(null);
  }, []);

  // Process images with AI
  const processImages = useCallback(async () => {
    if (referenceImages.length === 0) {
      setError('Please upload at least one reference image');
      return;
    }

    if (!testImage) {
      setError('Please upload a test image to analyze');
      return;
    }

    if (connectionStatus !== 'connected') {
      setError('API server is not connected. Please check the connection.');
      return;
    }

    setIsProcessing(true);
    setError(null);
    setSuccess(null);
    setProcessingResult(null);
    setUploadProgress(0);

    try {
      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 200);

      // Set the API URL for the service
      aiImageService.setApiUrl(apiUrl);

      // Prepare data for processing (base64 format)
      const referenceData = referenceImages.map(img => img.data);
      const testData = testImage.data;

      // Call AI service with the real API
      const result = await aiImageService.processImages(
        referenceData,
        testData,
        {
          sensitivity,
          threshold,
          useMockBackend: false
        }
      );

      clearInterval(progressInterval);
      setUploadProgress(100);

      setProcessingResult(result);

      const anomalyStatus = result.is_anomaly ? 'Anomaly Detected' : 'Normal';
      const score = (result.anomaly_score * 100).toFixed(1);
      setSuccess(`Analysis complete: ${anomalyStatus} (Score: ${score}%)`);

      setTimeout(() => setUploadProgress(0), 1000);
    } catch (err) {
      setError('Processing failed: ' + err.message);
      console.error('Processing error:', err);
      setUploadProgress(0);
    } finally {
      setIsProcessing(false);
    }
  }, [referenceImages, testImage, sensitivity, threshold, apiUrl, connectionStatus]);

  // Drag and drop handlers
  const handleRefDragOver = useCallback((e) => {
    e.preventDefault();
    setDragOverRef(true);
  }, []);

  const handleRefDragLeave = useCallback((e) => {
    e.preventDefault();
    setDragOverRef(false);
  }, []);

  const handleRefDrop = useCallback((e) => {
    e.preventDefault();
    setDragOverRef(false);
    const files = Array.from(e.dataTransfer.files);
    handleReferenceImagesUpload(files);
  }, [handleReferenceImagesUpload]);

  const handleTestDragOver = useCallback((e) => {
    e.preventDefault();
    setDragOverTest(true);
  }, []);

  const handleTestDragLeave = useCallback((e) => {
    e.preventDefault();
    setDragOverTest(false);
  }, []);

  const handleTestDrop = useCallback((e) => {
    e.preventDefault();
    setDragOverTest(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      handleTestImageUpload(files[0]);
    }
  }, [handleTestImageUpload]);

  // Format file size
  const formatFileSize = useCallback((bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }, []);

  // Get anomaly level description
  const getAnomalyLevel = useCallback((score) => {
    if (score >= 0.8) return { text: 'Critical Anomaly', color: 'from-red-500 to-red-600', icon: '🚨' };
    if (score >= 0.6) return { text: 'High Anomaly', color: 'from-orange-500 to-red-500', icon: '⚠️' };
    if (score >= 0.4) return { text: 'Medium Anomaly', color: 'from-yellow-500 to-orange-500', icon: '⚡' };
    if (score >= 0.2) return { text: 'Low Anomaly', color: 'from-blue-500 to-yellow-500', icon: '💡' };
    return { text: 'Normal', color: 'from-green-500 to-emerald-500', icon: '✅' };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      {/* Subtle Animated Background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-2000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-cyan-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative container mx-auto p-6 max-w-7xl">
        {/* Header */}
        <div className="text-center mb-8 pt-4">
          <h1 className="text-5xl font-black mb-3 bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500 bg-clip-text text-transparent">
            🤖 AI Anomaly Detection System
          </h1>
          <p className="text-gray-400 text-lg">Powered by Advanced Deep Learning Models</p>

          {/* Connection Status Badge */}
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20">
            <div className={`w-2 h-2 rounded-full animate-pulse ${
              connectionStatus === 'connected' ? 'bg-green-400' :
              connectionStatus === 'checking' ? 'bg-yellow-400' :
              connectionStatus === 'error' ? 'bg-red-400' :
              'bg-gray-400'
            }`}></div>
            <span className="text-sm text-gray-300">
              {connectionStatus === 'connected' ? 'API Connected' :
               connectionStatus === 'checking' ? 'Checking Connection...' :
               connectionStatus === 'error' ? 'Connection Error' :
               'Not Connected'}
            </span>
          </div>
        </div>

        {/* Settings Panel */}
        <div className="bg-gray-800 rounded-lg shadow-lg p-6 mb-6 border border-gray-700">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* API URL */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                API Server URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="http://192.168.88.69:8000"
                  className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"
                />
                <button
                  onClick={checkApiConnection}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                >
                  Test Connection
                </button>
              </div>
            </div>

            {/* Sensitivity */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Sensitivity
              </label>
              <select
                value={sensitivity}
                onChange={(e) => setSensitivity(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            {/* Threshold */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Threshold: {threshold}
              </label>
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.1"
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Reference Images Section */}
          <div className="bg-gray-800 rounded-lg shadow-lg p-6 border border-gray-700">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-white">Reference Images</h2>
                <p className="text-xs text-gray-400 mt-1">Upload up to 10 normal samples</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-1 bg-purple-600/20 text-purple-400 rounded-full text-xs">
                  {referenceImages.length}/10
                </span>
                {referenceImages.length > 0 && (
                  <button
                    onClick={clearReferenceImages}
                    className="px-3 py-1 bg-red-500/20 text-red-400 rounded-lg text-sm hover:bg-red-500/30 transition-colors"
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>

            <input
              ref={referenceInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleReferenceImagesUpload(e.target.files)}
              className="hidden"
            />

            {/* Reference Images Grid */}
            {referenceImages.length === 0 ? (
              <div
                className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                  dragOverRef
                    ? 'border-purple-400 bg-purple-500/10'
                    : 'border-gray-600 hover:border-purple-400/50'
                }`}
                onDragOver={handleRefDragOver}
                onDragLeave={handleRefDragLeave}
                onDrop={handleRefDrop}
              >
                <div className="space-y-3">
                  <div className="w-16 h-16 mx-auto bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                    <span className="text-2xl">📸</span>
                  </div>
                  <button
                    onClick={() => referenceInputRef.current.click()}
                    className="px-6 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-medium hover:from-purple-700 hover:to-pink-700 transition-all"
                  >
                    Select Images
                  </button>
                  <p className="text-gray-400 text-sm">or drag & drop here</p>
                </div>
              </div>
            ) : (
              <div
                className="grid grid-cols-5 gap-2"
                onDragOver={handleRefDragOver}
                onDragLeave={handleRefDragLeave}
                onDrop={handleRefDrop}
              >
                {referenceImages.map((img) => (
                  <div key={img.id} className="relative group">
                    <img
                      src={img.preview}
                      alt={img.name}
                      className="w-full h-24 object-cover rounded-lg border border-gray-600 group-hover:border-purple-400 transition-colors"
                    />
                    <button
                      onClick={() => removeReferenceImage(img.id)}
                      className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {referenceImages.length < 10 && (
                  <button
                    onClick={() => referenceInputRef.current.click()}
                    className={`border-2 border-dashed rounded-lg flex items-center justify-center h-24 transition-all ${
                      dragOverRef
                        ? 'border-purple-400 bg-purple-500/10'
                        : 'border-gray-600 hover:border-purple-400 hover:bg-gray-700'
                    }`}
                  >
                    <div className="text-center">
                      <div className="text-3xl mb-1">➕</div>
                      <div className="text-xs text-gray-400">Add More</div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Test Image Section */}
          <div className="bg-gray-800 rounded-lg shadow-lg p-6 border border-gray-700">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-white">Test Image</h2>
                <p className="text-xs text-gray-400 mt-1">Image to analyze for anomalies</p>
              </div>
              {testImage && (
                <button
                  onClick={clearTestImage}
                  className="px-3 py-1 bg-red-500/20 text-red-400 rounded-lg text-sm hover:bg-red-500/30 transition-colors"
                >
                  Remove
                </button>
              )}
            </div>

            {!testImage ? (
              <div
                className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                  dragOverTest
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : 'border-white/20 hover:border-cyan-400/50'
                }`}
                onDragOver={handleTestDragOver}
                onDragLeave={handleTestDragLeave}
                onDrop={handleTestDrop}
              >
                <input
                  ref={testInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files[0] && handleTestImageUpload(e.target.files[0])}
                  className="hidden"
                />

                <div className="space-y-3">
                  <div className="w-16 h-16 mx-auto bg-gradient-to-br from-cyan-500 to-blue-500 rounded-full flex items-center justify-center">
                    <span className="text-2xl">🔍</span>
                  </div>
                  <button
                    onClick={() => testInputRef.current.click()}
                    className="px-6 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-lg font-medium hover:from-cyan-700 hover:to-blue-700 transition-all"
                  >
                    Select Image
                  </button>
                  <p className="text-gray-400 text-sm">or drag & drop here</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative rounded-xl overflow-hidden">
                  <img
                    src={testImage.preview}
                    alt={testImage.name}
                    className="w-full h-64 object-cover"
                  />
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4">
                    <h4 className="font-medium text-white truncate">{testImage.name}</h4>
                    <p className="text-sm text-gray-300">{formatFileSize(testImage.size)}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Process Button */}
        <div className="text-center mb-6">
          <button
            onClick={processImages}
            disabled={!testImage || referenceImages.length === 0 || isProcessing || connectionStatus !== 'connected'}
            className="relative px-12 py-4 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-lg font-bold hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-105 shadow-xl"
          >
            {isProcessing ? (
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Processing...</span>
                {uploadProgress > 0 && <span className="text-sm">({uploadProgress}%)</span>}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span>🚀</span>
                <span>Analyze with AI</span>
              </div>
            )}
          </button>
          {uploadProgress > 0 && uploadProgress < 100 && (
            <div className="mt-2 w-64 mx-auto h-1 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              ></div>
            </div>
          )}
        </div>

        {/* Messages */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-xl backdrop-blur-sm">
            <div className="flex items-center gap-2 text-red-400">
              <span>❌</span>
              <span>{error}</span>
            </div>
          </div>
        )}

        {success && (
          <div className="mb-6 p-4 bg-green-500/10 border border-green-500/30 rounded-xl backdrop-blur-sm">
            <div className="flex items-center gap-2 text-green-400">
              <span>✅</span>
              <span>{success}</span>
            </div>
          </div>
        )}

        {/* Processing Results */}
        {processingResult && (
          <div className="bg-gray-800 rounded-lg shadow-lg p-6 border border-gray-700">
            <h2 className="text-2xl font-bold text-white mb-6">Analysis Results</h2>

            {/* Main Result Card */}
            <div className="mb-6 p-6 bg-gray-700 rounded-xl border border-gray-600">
              <div className="text-center">
                <div className="text-6xl mb-4">
                  {getAnomalyLevel(processingResult.anomaly_score).icon}
                </div>
                <div className={`text-4xl font-bold mb-2 bg-gradient-to-r ${getAnomalyLevel(processingResult.anomaly_score).color} bg-clip-text text-transparent`}>
                  {processingResult.is_anomaly ? 'ANOMALY DETECTED' : 'NORMAL'}
                </div>
                <div className="text-5xl font-black text-white mb-4">
                  {(processingResult.anomaly_score * 100).toFixed(1)}%
                </div>
                <div className={`inline-block px-4 py-2 rounded-full bg-gradient-to-r ${getAnomalyLevel(processingResult.anomaly_score).color} text-white font-medium`}>
                  {getAnomalyLevel(processingResult.anomaly_score).text}
                </div>
              </div>

              {/* Score Bar */}
              <div className="mt-6">
                <div className="w-full h-6 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full bg-gradient-to-r ${getAnomalyLevel(processingResult.anomaly_score).color} transition-all duration-1000 ease-out`}
                    style={{ width: `${processingResult.anomaly_score * 100}%` }}
                  ></div>
                </div>
              </div>
            </div>

            {/* Visualization Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              {/* Original Test Image */}
              <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                <h4 className="text-sm font-medium text-gray-300 mb-2">Original Image</h4>
                {testImage && (
                  <img
                    src={testImage.preview}
                    alt="Original"
                    className="w-full h-48 object-cover rounded-lg"
                  />
                )}
              </div>

              {/* Heatmap */}
              {processingResult.heatmap && (
                <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                  <h4 className="text-sm font-medium text-gray-300 mb-2">Anomaly Heatmap</h4>
                  <img
                    src={processingResult.heatmap}
                    alt="Heatmap"
                    className="w-full h-48 object-cover rounded-lg"
                  />
                </div>
              )}

              {/* Overlay */}
              {processingResult.overlay_image && (
                <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                  <h4 className="text-sm font-medium text-gray-300 mb-2">Overlay Result</h4>
                  <img
                    src={processingResult.overlay_image}
                    alt="Overlay"
                    className="w-full h-48 object-cover rounded-lg"
                  />
                </div>
              )}
            </div>

            {/* Processing Metadata */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">Processing Time</div>
                <div className="text-lg font-bold text-white">{processingResult.processing_time}s</div>
              </div>
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">Sensitivity</div>
                <div className="text-lg font-bold text-white capitalize">{processingResult.metadata?.sensitivity || sensitivity}</div>
              </div>
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">Threshold</div>
                <div className="text-lg font-bold text-white">{processingResult.metadata?.threshold || threshold}</div>
              </div>
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">Confidence</div>
                <div className="text-lg font-bold text-white">
                  {processingResult.confidence ? (processingResult.confidence * 100).toFixed(1) + '%' : 'N/A'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 pb-6 text-gray-400 text-sm">
          <p className="font-medium">AI Anomaly Detection System v2.0</p>
          <p className="text-xs mt-1 opacity-75">
            Powered by Deep Learning • {window.electronFetch ? 'Electron Mode' : 'Web Mode'}
          </p>
        </div>
      </div>

      {/* Styles */}
      <style jsx>{`
        @keyframes blob {
          0%, 100% {
            transform: translate(0, 0) scale(1);
          }
          25% {
            transform: translate(20px, -30px) scale(1.1);
          }
          50% {
            transform: translate(-20px, 20px) scale(1);
          }
          75% {
            transform: translate(30px, 10px) scale(0.9);
          }
        }

        @keyframes gradient {
          0%, 100% {
            background-size: 200% 200%;
            background-position: left center;
          }
          50% {
            background-size: 200% 200%;
            background-position: right center;
          }
        }

        .animate-blob {
          animation: blob 10s infinite;
        }

        .animation-delay-2000 {
          animation-delay: 2s;
        }

        .animation-delay-4000 {
          animation-delay: 4s;
        }

        .animate-gradient {
          background-size: 200% 200%;
          animation: gradient 3s ease infinite;
        }

        .slider::-webkit-slider-thumb {
          appearance: none;
          width: 20px;
          height: 20px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          border-radius: 50%;
          cursor: pointer;
        }

        .slider::-moz-range-thumb {
          width: 20px;
          height: 20px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          border-radius: 50%;
          cursor: pointer;
          border: none;
        }
      `}</style>
    </div>
  );
}