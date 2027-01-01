import { useEffect, useState, type RefObject } from 'react';
import { cameraRetryMs, errorNameOf, hasLivePicture, releaseCamera } from '../utils/backCamera';

const STILL_PICTURE_MS = 2000;

export type BackCameraState = 'opening' | 'live' | 'failed';

export function useBackCamera(videoRef: RefObject<HTMLVideoElement | null>, wanted: boolean): BackCameraState {
  const [state, setState] = useState<BackCameraState>('opening');

  useEffect(() => {
    if (!wanted) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('failed');
      return;
    }
    let stream: MediaStream | null = null;
    let closed = false;
    let opening = false;
    let refused = false;
    let worked = false;
    let attempt = 0;
    let retryTimer = 0;
    let pictureTimer = 0;

    const open = async () => {
      if (closed || opening || refused || hasLivePicture(stream)) return;
      window.clearTimeout(retryTimer);
      opening = true;
      try {
        const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        const video = videoRef.current;
        if (closed || !video) {
          releaseCamera(opened);
          return;
        }
        stream = opened;
        attempt = 0;
        worked = true;
        opened.getVideoTracks().forEach((track) => track.addEventListener('ended', openWhenSeen));
        video.srcObject = opened;
        video.play().catch(() => undefined);
        setState('live');
      } catch (error) {
        if (closed) return;
        const wait = cameraRetryMs(errorNameOf(error), attempt, worked);
        if (wait === null) {
          refused = errorNameOf(error) === 'NotAllowedError';
          setState('failed');
          return;
        }
        attempt += 1;
        retryTimer = window.setTimeout(() => void open(), wait);
      } finally {
        opening = false;
      }
    };

    const openAgain = () => {
      releaseCamera(stream);
      stream = null;
      attempt = 0;
      void open();
    };

    const wakePicture = (video: HTMLVideoElement) => {
      const stoppedAt = video.currentTime;
      video.play().catch(() => undefined);
      window.clearTimeout(pictureTimer);
      pictureTimer = window.setTimeout(() => {
        if (!closed && document.visibilityState === 'visible' && video.currentTime === stoppedAt) openAgain();
      }, STILL_PICTURE_MS);
    };

    const openWhenSeen = () => {
      if (closed || document.visibilityState !== 'visible') return;
      if (hasLivePicture(stream) && videoRef.current) wakePicture(videoRef.current);
      else openAgain();
    };

    void open();
    document.addEventListener('visibilitychange', openWhenSeen);
    return () => {
      closed = true;
      window.clearTimeout(retryTimer);
      window.clearTimeout(pictureTimer);
      document.removeEventListener('visibilitychange', openWhenSeen);
      releaseCamera(stream);
    };
  }, [videoRef, wanted]);

  return state;
}
