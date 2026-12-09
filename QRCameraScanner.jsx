import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Camera, RefreshCw, Upload, Search, CheckCircle, AlertCircle, VideoOff } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';

export default function QRCameraScanner({ onScanSuccess }) {
  const { language, t } = useLanguage();
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState([]);
  const [selectedCamera, setSelectedCamera] = useState(null);
  const [manualToken, setManualToken] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const scannerRef = useRef(null);
  const qrRegionId = "html5qr-code-region";

  // Enumerate cameras
  useEffect(() => {
    Html5Qrcode.getCameras().then(devices => {
      if (devices && devices.length) {
        setCameras(devices);
        setSelectedCamera(devices[0].id);
      }
    }).catch(err => {
      console.warn("Could not enumerate cameras:", err);
    });

    return () => {
      stopScanner();
    };
  }, []);

  const startScanner = async () => {
    setErrorMessage('');
    try {
      const el = document.getElementById(qrRegionId);
      if (!el) {
        setErrorMessage(language === 'ar' ? 'تعذر تهيئة نافذة الكاميرا' : 'Camera container element not ready');
        return;
      }
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode(qrRegionId);
      }

      const cameraId = selectedCamera || { facingMode: "environment" };

      await scannerRef.current.start(
        cameraId,
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        (decodedText, decodedResult) => {
          console.log("QR Code Scanned:", decodedText);
          stopScanner();
          onScanSuccess(decodedText);
        },
        (errorMessage) => {
          // ignore frame scan failure
        }
      );

      setIsScanning(true);
    } catch (err) {
      console.error("Camera start error:", err);
      setErrorMessage(language === 'ar'
        ? 'تعذر الوصول إلى الكاميرا. يمكنك استخدام البحث اليدوي أو تحميل صورة الرمز أدناه.'
        : 'Could not access device camera. Please use manual entry or upload a QR image.');
      setIsScanning(false);
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current && isScanning) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch (err) {
        console.warn("Stop scanner error:", err);
      }
    }
    setIsScanning(false);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const html5QrCode = new Html5Qrcode("hidden-qr-reader");
      const result = await html5QrCode.scanFile(file, true);
      onScanSuccess(result);
    } catch (err) {
      setErrorMessage(language === 'ar' ? 'لم يتم العثور على رمز QR صالح في الصورة المرفقة.' : 'No valid QR code found in uploaded image.');
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    onScanSuccess(manualToken.trim());
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Camera Viewport Area */}
      <div className="relative w-full aspect-video sm:aspect-[4/3] max-w-lg mx-auto bg-[#061B3A] rounded-3xl overflow-hidden border-2 border-[#D9A441]/55 shadow-lg flex flex-col items-center justify-center">
        
        {/* HTML5 QR Code DOM Target */}
        <div id={qrRegionId} className="w-full h-full"></div>
        <div id="hidden-qr-reader" className="hidden"></div>

        {/* Overlay scanning reticle when camera is active */}
        {isScanning && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-60 h-60 border-2 border-[#D9A441] rounded-2xl relative animate-pulse shadow-lg">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-[#D9A441] rounded-tl-lg"></div>
              <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-[#D9A441] rounded-tr-lg"></div>
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-[#D9A441] rounded-bl-lg"></div>
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-[#D9A441] rounded-br-lg"></div>
              {/* Scanline */}
              <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-[#D9A441] to-transparent absolute top-1/2 -translate-y-1/2 animate-bounce"></div>
            </div>
          </div>
        )}

        {/* Placeholder when camera is inactive */}
        {!isScanning && (
          <div className="p-8 text-center text-white space-y-3 z-10">
            <div className="w-16 h-16 rounded-full bg-[#D9A441]/20 text-[#D9A441] flex items-center justify-center mx-auto border border-[#D9A441]/50 shadow-md">
              <Camera className="w-8 h-8" />
            </div>
            <div>
              <div className="font-extrabold text-base text-[#D9A441]">
                {language === 'ar' ? 'ماسح بوابة الأمن الذكي' : 'Smart Security Gate Scanner'}
              </div>
              <div className="text-xs text-[#EAF1FA] mt-1 max-w-xs">
                {language === 'ar' ? 'انقر على تشغيل الكاميرا لمسح تصريح خروج الطالب وتأكيد الخروج' : 'Click start camera to scan student exit pass and verify authorization'}
              </div>
            </div>
            <button
              onClick={startScanner}
              className="px-6 py-2.5 rounded-xl btn-theme-gold font-extrabold text-xs"
            >
              {language === 'ar' ? 'تشغيل كاميرا المسح' : 'Activate Camera Scanner'}
            </button>
          </div>
        )}

        {/* Floating Scanner Controls when active */}
        {isScanning && (
          <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-3 px-4 z-20">
            <button
              onClick={stopScanner}
              className="px-4 py-2 rounded-xl btn-theme-gold text-xs font-bold"
            >
              {language === 'ar' ? 'إيقاف الكاميرا' : 'Stop Scanner'}
            </button>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Alternative Input Methods: File Upload or Quick Token Code */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg mx-auto w-full">
        
        {/* Upload QR Image file */}
        <label className="flex items-center justify-center gap-2.5 p-3 rounded-xl border border-dashed border-[#0B2854]/30 dark:border-[#D9A441]/35 hover:border-[#D9A441] cursor-pointer text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] bg-white dark:bg-[#0B2854] transition-all">
          <Upload className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
          <span>{language === 'ar' ? 'تحميل صورة QR من الجهاز' : 'Upload QR Image File'}</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>

        {/* Quick Demo Test Token Selector */}
        <div className="flex gap-2">
          <input
            type="text"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder={language === 'ar' ? 'رمز التحقق (Token أو رقم الإذن)...' : 'Enter Token or Permit #...'}
            className="flex-1 px-3 py-2 rounded-xl input-futuristic text-xs font-mono"
          />
          <button
            onClick={handleManualSubmit}
            className="px-4 py-2 rounded-xl btn-theme-primary text-xs font-bold"
          >
            <Search className="w-4 h-4 text-[#D9A441]" />
          </button>
        </div>
      </div>

      {/* Instant Demo Helper */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-[#64748B] dark:text-[#929BAD]">
        <span>{language === 'ar' ? 'رموز تجريبية سريعة:' : 'Quick Demo Tokens:'}</span>
        <button
          onClick={() => onScanSuccess('ESW-SEC-7F8A9B2C-J2-516165-2026')}
          className="text-emerald-600 dark:text-emerald-400 font-mono underline hover:text-emerald-500"
        >
          [Active Approved: Fakher J2]
        </button>
        <button
          onClick={() => onScanSuccess('ESW-SEC-W1-516167-USED')}
          className="text-blue-500 font-mono underline hover:text-blue-400"
        >
          [Already Used: Youssef W1]
        </button>
      </div>
    </div>
  );
}
