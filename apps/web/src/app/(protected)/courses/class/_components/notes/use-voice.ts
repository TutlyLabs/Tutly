import { useCallback, useEffect, useRef, useState } from "react";

import { usePlayer } from "@/components/player/context";
import {
  microphoneWords,
  type Recording,
  startVoice,
  type Voice,
} from "@/lib/voice-recorder";
import { toast } from "@tutly/ui/toast";

/** As many as fit into the line. */
const SHOWN = 60;

interface Speaking {
  seconds: number;
  levels: number[];
}

/** Records a voice note. The video waits meanwhile and goes on afterwards. */
export function useVoice(onVoice: (voice: Voice) => void) {
  const player = usePlayer();
  const [speaking, setSpeaking] = useState<Speaking | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const recording = useRef<Recording | null>(null);
  const isGone = useRef(false);

  // Leaving the page keeps what was said.
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      recording.current?.finish();
    };
  }, []);

  const start = useCallback(async () => {
    if (recording.current || isAsking) return;
    const wasPlaying = player.getState().isPlaying;
    const goOn = () => {
      player.set({ isHeld: false });
      if (wasPlaying && !isGone.current) player.play();
    };
    player.pause();
    player.set({ isHeld: true });
    setIsAsking(true);
    try {
      const started = await startVoice({
        onLevel: (seconds, level) =>
          setSpeaking((before) => ({
            seconds,
            levels: [...(before?.levels ?? []), level].slice(-SHOWN),
          })),
        onEnd: (voice) => {
          recording.current = null;
          setSpeaking(null);
          goOn();
          if (voice) onVoice(voice);
        },
      });
      recording.current = started;
      setSpeaking({ seconds: 0, levels: [] });
      if (isGone.current) started.discard();
    } catch (error) {
      goOn();
      toast.check(microphoneWords(error));
    } finally {
      setIsAsking(false);
    }
  }, [isAsking, onVoice, player]);

  return {
    speaking,
    isAsking,
    start,
    finish: () => recording.current?.finish(),
    discard: () => recording.current?.discard(),
  };
}
