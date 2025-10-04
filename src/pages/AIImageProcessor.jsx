import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import aiImageService from '../services/aiImageService';
import LanguageSwitcher from '../components/LanguageSwitcher';

export default function AIImageProcessor() {
  const { t } = useTranslation();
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
  const [modalImage, setModalImage] = useState(null);
  const [modalTitle, setModalTitle] = useState('');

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

  // Convert file to base64 with optional resizing
  const fileToBase64 = useCallback((file, maxWidth = null, maxHeight = null) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (e) => {
        if (maxWidth || maxHeight) {
          // Resize image if dimensions are specified
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;

            // Calculate new dimensions while maintaining aspect ratio
            if (maxWidth && width > maxWidth) {
              height = (maxWidth / width) * height;
              width = maxWidth;
            }
            if (maxHeight && height > maxHeight) {
              width = (maxHeight / height) * width;
              height = maxHeight;
            }

            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            // Convert to base64 with reduced quality for smaller payload
            resolve(canvas.toDataURL('image/jpeg', 0.7));
          };
          img.onerror = reject;
          img.src = e.target.result;
        } else {
          resolve(e.target.result);
        }
      };
      reader.onerror = error => reject(error);
    });
  }, []);

  // Handle reference images upload
  const handleReferenceImagesUpload = useCallback(async (files) => {
    setError(null);

    const maxImages = 10;
    const filesToProcess = Array.from(files).slice(0, maxImages - referenceImages.length);

    if (files.length > maxImages) {
      setError(t('errors.maxImages', { max: maxImages }));
    }

    try {
      const newImages = [];
      for (const file of filesToProcess) {
        if (file.type.startsWith('image/')) {
          // Also resize reference images to reduce payload size
          const base64 = await fileToBase64(file, 1024, 1024);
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
      setError(t('errors.uploadReference') + ': ' + err.message);
    }
  }, [referenceImages, fileToBase64, t]);

  // Handle test image upload
  const handleTestImageUpload = useCallback(async (file) => {
    setError(null);

    if (!file.type.startsWith('image/')) {
      setError(t('errors.invalidImage'));
      return;
    }

    try {
      // Resize test image to reasonable dimensions for processing (max 1024px)
      const base64 = await fileToBase64(file, 1024, 1024);
      setTestImage({
        id: Date.now(),
        name: file.name,
        data: base64,
        size: file.size,
        preview: URL.createObjectURL(file)
      });
      setProcessingResult(null);
    } catch (err) {
      setError(t('errors.uploadTest') + ': ' + err.message);
    }
  }, [fileToBase64, t]);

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
      setError(t('errors.minReference'));
      return;
    }

    if (!testImage) {
      setError(t('errors.noTestImage'));
      return;
    }

    if (connectionStatus !== 'connected') {
      setError(t('errors.notConnected'));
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

      const anomalyStatus = result.is_anomaly ? t('results.anomalyDetected') : t('results.normal');
      const score = (result.anomaly_score * 100).toFixed(1);
      setSuccess(`${t('processing.complete')}: ${anomalyStatus} (Score: ${score}%)`);

      setTimeout(() => setUploadProgress(0), 1000);
    } catch (err) {
      setError(t('errors.processingFailed') + ': ' + err.message);
      console.error('Processing error:', err);
      setUploadProgress(0);
    } finally {
      setIsProcessing(false);
    }
  }, [referenceImages, testImage, sensitivity, threshold, apiUrl, connectionStatus, t]);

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
    if (score >= 0.8) return { text: t('anomalyLevels.critical'), color: 'from-red-500 to-red-600', icon: '🚨' };
    if (score >= 0.6) return { text: t('anomalyLevels.high'), color: 'from-orange-500 to-red-500', icon: '⚠️' };
    if (score >= 0.4) return { text: t('anomalyLevels.medium'), color: 'from-yellow-500 to-orange-500', icon: '⚡' };
    if (score >= 0.2) return { text: t('anomalyLevels.low'), color: 'from-blue-500 to-yellow-500', icon: '💡' };
    return { text: t('anomalyLevels.normal'), color: 'from-green-500 to-emerald-500', icon: '✅' };
  }, [t]);

  // Open image in modal
  const openImageModal = useCallback((imageSrc, title) => {
    setModalImage(imageSrc);
    setModalTitle(title);
  }, []);

  // Close modal
  const closeModal = useCallback(() => {
    setModalImage(null);
    setModalTitle('');
  }, []);

  // Handle ESC key to close modal
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' && modalImage) {
        closeModal();
      }
    };

    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [modalImage, closeModal]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      {/* Subtle Animated Background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-2000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-cyan-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative container mx-auto p-6 max-w-7xl">
        {/* Header with Language Switcher */}
        <div className="flex justify-between items-start mb-8 pt-4">
          <div className="flex-1"></div>
          <div className="flex-1 text-center">
            <h1 className="text-5xl font-black mb-3 bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500 bg-clip-text text-transparent leading-tight pb-2 whitespace-nowrap">
              🤖 {t('header.title')}
            </h1>
            <p className="text-gray-400 text-lg">{t('header.subtitle')}</p>
          </div>
          <div className="flex-1 flex justify-end">
            <LanguageSwitcher />
          </div>
        </div>

        {/* Connection Status Badge */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20">
            <div className={`w-2 h-2 rounded-full animate-pulse ${
              connectionStatus === 'connected' ? 'bg-green-400' :
              connectionStatus === 'checking' ? 'bg-yellow-400' :
              connectionStatus === 'error' ? 'bg-red-400' :
              'bg-gray-400'
            }`}></div>
            <span className="text-sm text-gray-300">
              {connectionStatus === 'connected' ? t('connection.connected') :
               connectionStatus === 'checking' ? t('connection.checking') :
               connectionStatus === 'error' ? t('connection.error') :
               t('connection.notConnected')}
            </span>
          </div>
        </div>

        {/* Settings Panel */}
        <div className="bg-gray-800 rounded-lg shadow-lg p-6 mb-6 border border-gray-700">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* API URL */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                {t('settings.apiUrl')}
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
                  {t('settings.testConnection')}
                </button>
              </div>
            </div>

            {/* Sensitivity */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                {t('settings.sensitivity')}
              </label>
              <select
                value={sensitivity}
                onChange={(e) => setSensitivity(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="low">{t('settings.low')}</option>
                <option value="medium">{t('settings.medium')}</option>
                <option value="high">{t('settings.high')}</option>
              </select>
            </div>

            {/* Threshold */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                {t('settings.threshold')}: {threshold}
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
                <h2 className="text-xl font-bold text-white">{t('referenceImages.title')}</h2>
                <p className="text-xs text-gray-400 mt-1">{t('referenceImages.subtitle')}</p>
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
                    {t('referenceImages.clearAll')}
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
                    {t('referenceImages.selectImages')}
                  </button>
                  <p className="text-gray-400 text-sm">{t('referenceImages.dragDrop')}</p>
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
                      <div className="text-xs text-gray-400">{t('referenceImages.addMore')}</div>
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
                <h2 className="text-xl font-bold text-white">{t('testImage.title')}</h2>
                <p className="text-xs text-gray-400 mt-1">{t('testImage.subtitle')}</p>
              </div>
              {testImage && (
                <button
                  onClick={clearTestImage}
                  className="px-3 py-1 bg-red-500/20 text-red-400 rounded-lg text-sm hover:bg-red-500/30 transition-colors"
                >
                  {t('testImage.remove')}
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
                    {t('testImage.selectImage')}
                  </button>
                  <p className="text-gray-400 text-sm">{t('referenceImages.dragDrop')}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative rounded-xl overflow-hidden">
                  <img
                    src={testImage.preview}
                    alt={testImage.name}
                    className="w-full h-96 object-contain bg-gray-900"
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
                <span>{t('processing.processing')}</span>
                {uploadProgress > 0 && <span className="text-sm">({uploadProgress}%)</span>}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span>🚀</span>
                <span>{t('processing.analyze')}</span>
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
            <h2 className="text-2xl font-bold text-white mb-6">{t('results.title')}</h2>

            {/* Main Result Card */}
            <div className="mb-6 p-6 bg-gray-700 rounded-xl border border-gray-600">
              <div className="text-center">
                <div className="text-6xl mb-4">
                  {getAnomalyLevel(processingResult.anomaly_score).icon}
                </div>
                <div className={`text-4xl font-bold mb-2 bg-gradient-to-r ${getAnomalyLevel(processingResult.anomaly_score).color} bg-clip-text text-transparent`}>
                  {processingResult.is_anomaly ? t('results.anomalyDetected') : t('results.normal')}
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
              {/* Original Test Image */}
              <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                <h4 className="text-sm font-medium text-gray-300 mb-3">{t('results.originalImage')}</h4>
                {testImage && (
                  <div className="relative group">
                    <img
                      src={testImage.preview}
                      alt="Original"
                      className="w-full h-80 object-contain bg-gray-900 rounded-lg cursor-pointer transition-transform hover:scale-[1.02]"
                      onClick={() => openImageModal(testImage.preview, t('results.originalImage'))}
                    />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                      <div className="bg-black/60 text-white px-4 py-2 rounded-lg flex items-center gap-2">
                        <span>🔍</span>
                        <span>{t('results.clickToEnlarge')}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Heatmap */}
              {processingResult.heatmap && (
                <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                  <h4 className="text-sm font-medium text-gray-300 mb-3">{t('results.anomalyHeatmap')}</h4>
                  <div className="relative group">
                    <img
                      src={processingResult.heatmap}
                      alt="Heatmap"
                      className="w-full h-80 object-contain bg-gray-900 rounded-lg cursor-pointer transition-transform hover:scale-[1.02]"
                      onClick={() => openImageModal(processingResult.heatmap, t('results.anomalyHeatmap'))}
                    />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                      <div className="bg-black/60 text-white px-4 py-2 rounded-lg flex items-center gap-2">
                        <span>🔍</span>
                        <span>{t('results.clickToEnlarge')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Overlay */}
              {processingResult.overlay_image && (
                <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                  <h4 className="text-sm font-medium text-gray-300 mb-3">{t('results.overlayResult')}</h4>
                  <div className="relative group">
                    <img
                      src={processingResult.overlay_image}
                      alt="Overlay"
                      className="w-full h-80 object-contain bg-gray-900 rounded-lg cursor-pointer transition-transform hover:scale-[1.02]"
                      onClick={() => openImageModal(processingResult.overlay_image, t('results.overlayResult'))}
                    />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                      <div className="bg-black/60 text-white px-4 py-2 rounded-lg flex items-center gap-2">
                        <span>🔍</span>
                        <span>{t('results.clickToEnlarge')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Processing Metadata */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">{t('results.processingTime')}</div>
                <div className="text-lg font-bold text-white">{processingResult.processing_time}s</div>
              </div>
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">{t('settings.sensitivity')}</div>
                <div className="text-lg font-bold text-white capitalize">{processingResult.metadata?.sensitivity || sensitivity}</div>
              </div>
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">{t('settings.threshold')}</div>
                <div className="text-lg font-bold text-white">{processingResult.metadata?.threshold || threshold}</div>
              </div>
              <div className="bg-gray-700 rounded-lg p-3 border border-gray-600">
                <div className="text-xs text-gray-400">{t('results.confidence')}</div>
                <div className="text-lg font-bold text-white">
                  {processingResult.confidence ? (processingResult.confidence * 100).toFixed(1) + '%' : 'N/A'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 pb-6 text-gray-400 text-sm">
          <p className="font-medium">{t('footer.version')}</p>
          <p className="text-xs mt-1 opacity-75">
            {t('footer.powered')} • {window.electronFetch ? t('footer.electronMode') : t('footer.webMode')}
          </p>
        </div>
      </div>

      {/* Image Modal */}
      {modalImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div className="relative max-w-[90vw] max-h-[90vh]">
            {/* Close button */}
            <button
              onClick={closeModal}
              className="absolute -top-12 right-0 text-white text-xl bg-white/10 hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center transition-colors"
            >
              ✕
            </button>

            {/* Modal title */}
            <div className="absolute -top-12 left-0 text-white text-lg font-medium">
              {modalTitle}
            </div>

            {/* Modal image */}
            <img
              src={modalImage}
              alt={modalTitle}
              className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />

            {/* Instructions */}
            <div className="absolute -bottom-10 left-1/2 transform -translate-x-1/2 text-white/60 text-sm whitespace-nowrap">
              {t('results.clickToClose')}
            </div>
          </div>
        </div>
      )}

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