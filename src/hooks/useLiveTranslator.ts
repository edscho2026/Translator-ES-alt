import { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

/**
 * Holt einen kurzlebigen Auth-Token vom Backend. Der echte GEMINI_API_KEY
 * verbleibt serverseitig und wird niemals an den Browser ausgeliefert.
 */
async function fetchEphemeralToken(): Promise<string> {
    const res = await fetch('/api/auth-token', { method: 'POST' });
    if (!res.ok) {
        throw new Error(`Auth-Token konnte nicht erzeugt werden (HTTP ${res.status}).`);
    }
    const data = await res.json();
    if (!data?.token) {
        throw new Error('Antwort des Auth-Endpoints enthält keinen Token.');
    }
    return data.token as string;
}

const workletCode = `
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096;
    this.buffer = new Int16Array(this.bufferSize);
    this.offset = 0;
  }
  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (input && input.length > 0) {
      const channel = input[0];
      for (let i = 0; i < channel.length; i++) {
        let sample = Math.max(-1, Math.min(1, channel[i]));
        this.buffer[this.offset++] = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
        if (this.offset >= this.bufferSize) {
          this.port.postMessage(this.buffer);
          this.buffer = new Int16Array(this.bufferSize);
          this.offset = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('pcm-processor', PCMProcessor);
`;

function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

export function useLiveTranslator(lang1: string, lang2: string) {
    const [isConnecting, setIsConnecting] = useState(false);
    const [isConnected, setIsConnected] = useState(false);
    const [error, setError] = useState<string>('');
    const [isThinking, setIsThinking] = useState(false);
    
    const sessionRef = useRef<any>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const micStreamRef = useRef<MediaStream | null>(null);
    const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const workletNodeRef = useRef<AudioWorkletNode | null>(null);
    const nextPlayTimeRef = useRef<number>(0);
    const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

    const connect = async () => {
        setIsConnecting(true);
        setError('');
        setIsThinking(false);

        try {
            const audioCtx = new AudioContext({ sampleRate: 16000 });
            audioContextRef.current = audioCtx;

            // Ephemeral Token vom Backend holen und damit einen GenAI-Client
            // mit v1alpha-API erzeugen (Voraussetzung für ephemeral tokens).
            const ephemeralToken = await fetchEphemeralToken();
            const ai = new GoogleGenAI({
                apiKey: ephemeralToken,
                httpOptions: { apiVersion: 'v1alpha' },
            });

            const micStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    sampleRate: 16000
                }
            });
            micStreamRef.current = micStream;
            
            const blob = new Blob([workletCode], { type: 'application/javascript' });
            await audioCtx.audioWorklet.addModule(URL.createObjectURL(blob));
            
            const sessionPromise = ai.live.connect({
                model: 'gemini-3.1-flash-live-preview',
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } },
                    },
                    systemInstruction: `You are an extremely accurate real-time voice translator. You are facilitating a conversation between a speaker of ${lang1} and a speaker of ${lang2}. Listen closely to the incoming audio. If you detect the user speaking ${lang1}, immediately translate it to ${lang2}. If you detect the user speaking ${lang2}, immediately translate it to ${lang1}. Speak ONLY the translated text. Do not introduce the translation. Do not add filler words like 'Sure' or 'Okay'. Do not explain what you are doing. Just provide the natural, fluent translation.`,
                },
                callbacks: {
                    onopen: () => {
                        setIsConnecting(false);
                        setIsConnected(true);
                        
                        const source = audioCtx.createMediaStreamSource(micStream);
                        sourceNodeRef.current = source;
                        
                        const worklet = new AudioWorkletNode(audioCtx, 'pcm-processor');
                        workletNodeRef.current = worklet;
                        
                        worklet.port.onmessage = (event) => {
                            const buffer = event.data as Int16Array;
                            const base64Data = arrayBufferToBase64(buffer.buffer);
                            sessionPromise.then((session: any) => {
                                session.sendRealtimeInput({
                                    audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
                                });
                            });
                        };
                        
                        source.connect(worklet);
                        
                        // Give it an initial starting point
                        nextPlayTimeRef.current = audioCtx.currentTime;
                    },
                    onmessage: (message: LiveServerMessage) => {
                        setIsThinking(false); // If we get a message, we might want to clear a thinking state
                        
                        if (message.serverContent?.interrupted) {
                            activeSourcesRef.current.forEach(source => {
                                try { source.stop(); } catch(e) {}
                            });
                            activeSourcesRef.current.clear();
                            if (audioContextRef.current) {
                                nextPlayTimeRef.current = audioContextRef.current.currentTime;
                            }
                        }
                        
                        const parts = message.serverContent?.modelTurn?.parts;
                        if (parts && parts.length > 0) {
                            const base64Audio = parts[0]?.inlineData?.data;
                            if (base64Audio && audioContextRef.current) {
                                playAudio(base64Audio, audioContextRef.current);
                            }
                        }
                        
                        // We could detect when AI finishes or is about to start
                        if (message.serverContent?.turnComplete) {
                            setIsThinking(false);
                        }
                    },
                    onclose: () => {
                        disconnect();
                    },
                    onerror: (err: any) => {
                        console.error('Live API Error:', err);
                        setError(err.message || 'An error occurred during the live session.');
                        disconnect();
                    }
                }
            });
            sessionRef.current = sessionPromise;
        } catch (err: any) {
            console.error('Failed to connect:', err);
            setError(err.message || 'Failed to start microphone or connect to AI.');
            setIsConnecting(false);
            disconnect();
        }
    };
    
    const playAudio = (base64Data: string, audioCtx: AudioContext) => {
        const binaryString = atob(base64Data);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        
        const int16Array = new Int16Array(bytes.buffer);
        const float32Array = new Float32Array(int16Array.length);
        for (let i = 0; i < int16Array.length; i++) {
            float32Array[i] = int16Array[i] / 32768.0;
        }
        
        const audioBuffer = audioCtx.createBuffer(1, float32Array.length, 24000);
        audioBuffer.getChannelData(0).set(float32Array);
        
        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioCtx.destination);
        
        source.onended = () => {
            activeSourcesRef.current.delete(source);
        };
        activeSourcesRef.current.add(source);
        
        const currentTime = audioCtx.currentTime;
        if (nextPlayTimeRef.current < currentTime) {
            nextPlayTimeRef.current = currentTime;
        }
        source.start(nextPlayTimeRef.current);
        nextPlayTimeRef.current += audioBuffer.duration;
    };

    const disconnect = useCallback(() => {
        setIsConnecting(false);
        setIsConnected(false);
        setIsThinking(false);
        
        if (sessionRef.current) {
            sessionRef.current.then((session: any) => {
                 try { session.close(); } catch(e) {}
            });
            sessionRef.current = null;
        }
        
        if (workletNodeRef.current) {
            workletNodeRef.current.disconnect();
            workletNodeRef.current = null;
        }
        
        if (sourceNodeRef.current) {
            sourceNodeRef.current.disconnect();
            sourceNodeRef.current = null;
        }
        
        if (micStreamRef.current) {
            micStreamRef.current.getTracks().forEach(t => t.stop());
            micStreamRef.current = null;
        }
        
        if (audioContextRef.current) {
            audioContextRef.current.close();
            audioContextRef.current = null;
        }

        activeSourcesRef.current.forEach(source => {
            try { source.stop(); } catch(e) {}
        });
        activeSourcesRef.current.clear();
        
    }, []);

    return { isConnecting, isConnected, isThinking, connect, disconnect, error };
}
