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
  // 记录启动时间，用于日志
  const startTimeRef = useRef<number>(0);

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
    const durationSec = Math.round((Date.now() - startTimeRef.current) / 1000);
    const chunkCount = audioChunksRef.current.length;
    const totalSize = audioChunksRef.current.reduce((sum, chunk) => sum + chunk.size, 0);

    console.info(`[Recording] onstop触发 | 录音时长: ${durationSec}s | 分片数: ${chunkCount} | 总大小: ${(totalSize / 1024 / 1024).toFixed(2)}MB`);

    const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    console.info(`[Recording] 生成blob | size: ${(blob.size / 1024 / 1024).toFixed(2)}MB | type: ${blob.type}`);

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
      console.info('[Recording] 尝试获取麦克风权限...');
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
        const durationSec = Math.round((Date.now() - startTimeRef.current) / 1000);
        console.error(`[Recording] MediaRecorder错误 | 已录时长: ${durationSec}s | 已有分片: ${audioChunksRef.current.length} | error: ${errorEvent.error || errorEvent.message}`);
        if (audioChunksRef.current.length > 0) {
          console.info('[Recording] 虽然出错，但尝试保存已有录音数据');
          handleRecorderStop();
        } else {
          setIsRecording(false);
          setAudioError('录音过程中出错');
          cleanupStream();
        }
      };

      mediaRecorder.start(5000); // 每5秒触发一次 ondataavailable，避免长时间录音内存暴涨
      startTimeRef.current = Date.now();
      setIsRecording(true);
      setRecordingTime(0);
      setAudioError(null);

      // 定时器：每秒更新计时 + 每分钟输出一次状态日志
      let lastLogTime = Date.now();
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
        // 每60秒输出一次录音状态日志
        if (Date.now() - lastLogTime >= 60000) {
          const elapsed = Math.round((Date.now() - startTimeRef.current) / 1000);
          const chunkCount = audioChunksRef.current.length;
          console.info(`[Recording] 运行中 | 已录: ${elapsed}s | 分片数: ${chunkCount}`);
          lastLogTime = Date.now();
        }
      }, 1000);

      console.info('[Recording] 录音启动成功, 分片间隔5s');
      return true;
    } catch (error) {
      console.error('[Recording] 启动录音失败:', error);
      setAudioError('无法访问麦克风，录音功能已禁用，但访谈仍可继续进行');
      return false;
    }
  }, [handleRecorderStop]);

  const stop = useCallback((): Promise<Blob | null> => {
    return new Promise<Blob | null>((resolve) => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        const durationSec = Math.round((Date.now() - startTimeRef.current) / 1000);
        console.info(`[Recording] 主动停止录音 | 已录时长: ${durationSec}s | 分片数: ${audioChunksRef.current.length}`);
        // 注册 resolve，等 onstop 回调时调用
        stopResolveRef.current = resolve;
        mediaRecorderRef.current.stop();
      } else {
        console.warn(`[Recording] stop()时MediaRecorder状态异常: ${mediaRecorderRef.current?.state || 'null'}, 返回当前audioBlob`);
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
        console.warn('[Recording] 组件卸载时录音仍在进行，强制停止');
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  return { isRecording, recordingTime, audioError, audioBlob, start, stop, formatTime };
}
