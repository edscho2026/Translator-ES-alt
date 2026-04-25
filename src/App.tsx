import { useState, useEffect } from 'react';
import { Mic, Square, Languages, Settings, CircleAlert, Waves } from 'lucide-react';
import { useLiveTranslator } from './hooks/useLiveTranslator';

const LANGUAGES = [
  'Deutsch',
  'English',
  'Español',
  'Français',
  'Türkçe',
  'Hrvatski',
  'Български'
];

export default function App() {
  const [lang1, setLang1] = useState('Deutsch');
  const [lang2, setLang2] = useState('English');
  const [hasStarted, setHasStarted] = useState(false);

  const { isConnecting, isConnected, connect, disconnect, error } = useLiveTranslator(lang1, lang2);

  // Re-connect cleanly if languages change and we are connected
  useEffect(() => {
    if (isConnected) {
      disconnect();
      // small timeout to allow graceful teardown
      const t = setTimeout(() => {
        connect();
      }, 500);
      return () => clearTimeout(t);
    }
  }, [lang1, lang2]);

  return (
    <div className="min-h-screen bg-[#f5f5f0] text-[#2c2c26] font-sans flex flex-col pt-6 pb-32 items-center px-4 sm:px-6 relative overflow-x-hidden">
      
      {/* Decorative background blur */}
      <div className="fixed top-[-20%] left-[-10%] w-[50%] h-[50%] bg-[#5a5a40] opacity-5 blur-[120px] pointer-events-none rounded-full"></div>
      <div className="fixed bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-[#b97a57] opacity-5 blur-[120px] pointer-events-none rounded-full"></div>

      <div className="z-10 w-full max-w-md flex flex-col flex-1 justify-center h-full">
        
        <div className="flex flex-col gap-6">
          {/* Header */}
          <div className="text-center mb-2">
          <div className="inline-flex items-center justify-center p-4 bg-white border border-[#d8d8ce] rounded-full shadow-sm mb-4">
            <Languages className="w-8 h-8 text-[#5a5a40]" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#2c2c26] uppercase text-center">
            Live Translator by ES
          </h1>
          <p className="text-xs font-medium opacity-40 mt-2 tracking-widest uppercase">
            Real-time Voice Translation
          </p>
        </div>

        {/* Translation Setup */}
        <div className="w-full bg-white rounded-3xl p-8 border border-[#d8d8ce] shadow-sm">
          <div className="flex flex-col items-center gap-6 relative">
            <div className="w-full flex flex-col">
              <label className="text-[10px] font-bold opacity-40 uppercase tracking-widest pl-1 mb-2">
                Language 1
              </label>
              <div className="inline-flex items-center gap-2 px-4 py-3 bg-[#f5f5f0] rounded-full border border-[#d8d8ce] w-full">
                <span className="w-2 h-2 bg-[#5a5a40] rounded-full shrink-0"></span>
                <select
                  value={lang1}
                  onChange={(e) => setLang1(e.target.value)}
                  disabled={isConnecting}
                  className="bg-transparent w-full text-sm font-medium focus:outline-none cursor-pointer pr-2 text-[#2c2c26] disabled:opacity-50 appearance-none"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            
            <div className="w-8 h-8 flex items-center justify-center z-10 text-[#5a5a40] opacity-40 my-[-16px]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 10v12"/><path d="M15 10v12"/><path d="M15 2l-6 6-6-6"/><path d="M21 22l-6-6-6 6"/></svg>
            </div>

            <div className="w-full flex flex-col">
              <label className="text-[10px] font-bold opacity-40 uppercase tracking-widest pl-1 mb-2 text-right">
                Language 2
              </label>
              <div className="inline-flex items-center gap-2 px-4 py-3 bg-[#f5f5f0] rounded-full border border-[#d8d8ce] w-full justify-end" dir="rtl">
                <span className="w-2 h-2 bg-[#b97a57] rounded-full shrink-0 ml-2"></span>
                <select
                  value={lang2}
                  onChange={(e) => setLang2(e.target.value)}
                  disabled={isConnecting}
                  className="bg-transparent w-full text-sm font-medium focus:outline-none cursor-pointer text-[#2c2c26] disabled:opacity-50 appearance-none text-right placeholder-right"
                  dir="ltr"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="w-full bg-[#f5f5f0] border border-[#d8d8ce] text-[#b97a57] rounded-xl px-4 py-3 text-sm flex items-start gap-2">
            <CircleAlert className="w-5 h-5 shrink-0" />
            <p className="flex-1">{error}</p>
          </div>
        )}
        </div>

        {/* Action Area */}
        <div className="flex flex-col items-center justify-center flex-1 my-6 min-h-[200px]">
          <button
            onClick={() => isConnected ? disconnect() : connect()}
            disabled={isConnecting}
            className={`
              relative group flex items-center justify-center w-20 h-20 rounded-full shadow-lg transition-all duration-300 border
              ${isConnected 
                  ? 'bg-[#5a5a40] border-[#5a5a40] hover:scale-105 text-white active:scale-95 shadow-[#5a5a40]/20' 
                  : 'bg-white border-[#d8d8ce] hover:bg-[#f5f5f0] text-[#5a5a40] hover:scale-105 active:scale-95'}
              ${isConnecting ? 'opacity-70 scale-95 pointer-events-none' : ''}
            `}
          >
            {isConnecting ? (
              <div className="w-8 h-8 rounded-full border-4 border-[#5a5a40] border-t-transparent animate-spin" />
            ) : isConnected ? (
             <div className="flex flex-col items-center justify-center absolute inset-0 z-10 w-full h-full"> 
                <Square className="w-6 h-6 fill-current" />
             </div>
            ) : (
             <div className="flex flex-col items-center justify-center absolute inset-0 z-10 w-full h-full">
                <Mic className="w-8 h-8" />
             </div>
            )}

            {/* Ripple effect when active */}
            {isConnected && (
              <div className="absolute inset-0 rounded-full animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite] bg-[#5a5a40] opacity-20"></div>
            )}
          </button>
          
          <div className="mt-8 text-center h-12">
            {isConnected ? (
              <div className="flex flex-col items-center animate-fade-in">
                 <p className="text-[#5a5a40] text-sm uppercase tracking-widest font-bold">Live Transkription aktiv...</p>
                 <p className="text-[#2c2c26] opacity-40 text-xs mt-1 uppercase tracking-widest">Speak natively in {lang1} or {lang2}</p>
              </div>
            ) : isConnecting ? (
              <p className="opacity-40 font-medium text-sm font-sans uppercase tracking-widest">Connecting to AI...</p>
            ) : (
              <p className="opacity-40 font-medium text-sm font-sans uppercase tracking-widest">Tap the microphone to start</p>
            )}
          </div>
        </div>

      </div>
      
      {/* Banner */}
      <div className="fixed bottom-6 left-0 right-0 flex justify-center z-50 px-4 pointer-events-none">
        <div className="bg-white/95 backdrop-blur-md border border-[#d8d8ce] px-5 py-3 rounded-2xl shadow-xl text-[10px] uppercase tracking-widest opacity-90 font-bold text-center max-w-[90%] sm:max-w-md pointer-events-auto leading-relaxed text-[#5a5a40]">
            Hinweis: Dieser Translator läuft gegenwärtig noch nicht in der geschützten Uniklinik-Umgebung.
        </div>
      </div>
      
    </div>
  );
}
