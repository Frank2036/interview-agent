'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

interface UseRecordingReturn {
  isRecording: boolean;
  recordingTime: number;
  audioError: string | null;
  audioBlob: Blob | null;
  start: () => Promise<boolean>;
  stop: () => Promise<Blob | null>;
  formatTime: (seconds: number) => string;
}

export function useRecording(): UseRecordingReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // 用于 resolve stop() 返回的 Promise
  const stopResolveRef = useRef<((blob: Blob | null) => void) | null>(null);

  // 释放麦克风和清理计时器
  const cleanupStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // MediaRecorder.onstop 的统一处理
  const handleRecorderStop = useCallback(() => {
    const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    setAudioBlob(blob);
    setIsRecording(false);
    cleanupStream();

    // 如果 stop() 正在等待，resolve 它
    if (stopResolveRef.current) {
      stopResolveRef.current(blob);
      stopResolveRef.current = null;
    }
  }, [cleanupStream]);

  const start = useCallback(async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      setAudioBlob(null);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      // 统一使用 onstop 回调
      mediaRecorder.onstop = handleRecorderStop;
      // 监听录音意外错误，保留已有数据
      mediaRecorder.onerror = (event: Event) => {
        const errorEvent = event as ErrorEvent;
        console.error('[Recording] MediaRecorder 错误:', errorEvent.error || errorEvent.message);
        if (audioChunksRef.current.length > 0) {
          handleRecorderStop();
        } else {
          setIsRecording(false);
          setAudioError('录音过程中出错');
          cleanupStream();
        }
      };

      mediaRecorder.start(5000); // 每5秒触发一次 ondataavailable，避免长时间录音内存暴涨
      setIsRecording(true);
      setRecordingTime(0);
      setAudioError(null);

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

      return true;
    } catch (error) {
      console.error('启动录音失败:', error);
      setAudioError('无法访问麦克风，录音功能已禁用，但访谈仍可继续进行');
      return false;
    }
  }, [handleRecorderStop]);

  const stop = useCallback((): Promise<Blob | null> => {
    return new Promise<Blob | null>((resolve) => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        // 注册 resolve，等 onstop 回调时调用
        stopResolveRef.current = resolve;
        mediaRecorderRef.current.stop();
      } else {
        // 不在录音状态，直接返回当前 blob
        resolve(audioBlob);
      }
    });
  }, [audioBlob]);

  const formatTime = useCallback((seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  return { isRecording, recordingTime, audioError, audioBlob, start, stop, formatTime };
}
