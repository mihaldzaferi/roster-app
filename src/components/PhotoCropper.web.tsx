import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PHOTO_SIZE, setCropper } from '../lib/photo';
import { useColors } from '../lib/theme';
import { fadeInStyle, popInStyle } from './motion';
import { Btn, T } from './ui';

/*
 * Browsers can't crop in the photo picker, so after picking a photo on the web you place it
 * here: drag to move it, zoom with the slider (or a trackpad / mouse wheel), and the circle
 * shows how the avatar will look. Saves a square image like the phone's crop screen does.
 */

/** The crop area, in CSS pixels. */
const BOX = 280;
const MAX_ZOOM = 4;

type Request = { uri: string; done: (cropped: string | null) => void };

/** Mounted once at the root; pickSquarePhoto() opens it through setCropper. */
export function PhotoCropHost() {
  const [request, setRequest] = useState<Request | null>(null);
  useEffect(() => {
    setCropper((uri) => new Promise((done) => setRequest({ uri, done })));
    return () => setCropper(null);
  }, []);
  if (!request) return null;
  const finish = (cropped: string | null) => {
    request.done(cropped);
    setRequest(null);
  };
  return <Cropper key={request.uri} uri={request.uri} onDone={finish} />;
}

type Pos = { x: number; y: number };

function Cropper({ uri, onDone }: { uri: string; onDone: (cropped: string | null) => void }) {
  const c = useColors();
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  // Where the image's top-left corner sits inside the crop area.
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const drag = useRef<{ px: number; py: number; from: Pos } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // At zoom 1 the photo's shorter side just fills the crop area.
  const base = img ? BOX / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const scale = base * zoom;
  const w = img ? img.naturalWidth * scale : BOX;
  const h = img ? img.naturalHeight * scale : BOX;
  /** Keeps the photo covering the whole crop area. */
  const fit = (p: Pos, ww = w, hh = h): Pos => ({ x: Math.min(0, Math.max(BOX - ww, p.x)), y: Math.min(0, Math.max(BOX - hh, p.y)) });

  const cancel = useEffectEvent(() => onDone(null));
  useEffect(() => {
    const el = new Image();
    el.onload = () => {
      const s = BOX / Math.min(el.naturalWidth, el.naturalHeight);
      setPos({ x: (BOX - el.naturalWidth * s) / 2, y: (BOX - el.naturalHeight * s) / 2 });
      setImg(el);
    };
    el.onerror = () => cancel();
    el.src = uri;
  }, [uri]);

  /** Zooms around the middle of the crop area, so what's centred stays centred. */
  const zoomTo = (next: number) => {
    if (!img) return;
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const s1 = base * z;
    const cx = (BOX / 2 - pos.x) / scale;
    const cy = (BOX / 2 - pos.y) / scale;
    setZoom(z);
    setPos(fit({ x: BOX / 2 - cx * s1, y: BOX / 2 - cy * s1 }, img.naturalWidth * s1, img.naturalHeight * s1));
  };
  const onWheel = useEffectEvent((e: WheelEvent) => zoomTo(zoom * (1 - e.deltaY * 0.0025)));

  // React's wheel listener is passive, and this one must stop the page behind from scrolling.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const listener = (e: WheelEvent) => {
      e.preventDefault();
      onWheel(e);
    };
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, [img]);

  const save = () => {
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_SIZE;
    const side = BOX / scale;
    canvas.getContext('2d')?.drawImage(img, -pos.x / scale, -pos.y / scale, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    onDone(canvas.toDataURL('image/jpeg', 0.88));
  };
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') onDone(null);
    if (e.key === 'Enter') save();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    document.addEventListener('keydown', listener, true);
    return () => document.removeEventListener('keydown', listener, true);
  }, []);

  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14, 12, 10, 0.55)' }, fadeInStyle()]} />
      <View
        role="dialog"
        aria-label="Crop photo"
        style={[
          { width: '100%', maxWidth: 360, backgroundColor: c.bg, borderRadius: 22, padding: 20, gap: 16, alignItems: 'center' },
          { shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 48, shadowOffset: { width: 0, height: 24 } },
          popInStyle(),
        ]}
      >
        <Text style={{ alignSelf: 'stretch', fontSize: 20, fontWeight: '800', color: c.ink, letterSpacing: -0.4 }}>Crop photo</Text>
        <div
          ref={box}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { px: e.clientX, py: e.clientY, from: pos };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) setPos(fit({ x: d.from.x + e.clientX - d.px, y: d.from.y + e.clientY - d.py }));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          style={{
            position: 'relative',
            width: BOX,
            height: BOX,
            flexShrink: 0,
            overflow: 'hidden',
            borderRadius: 14,
            background: '#111',
            cursor: img ? 'grab' : 'default',
            touchAction: 'none',
            userSelect: 'none',
          }}
        >
          {img && (
            <img
              src={uri}
              alt=""
              draggable={false}
              style={{ position: 'absolute', left: pos.x, top: pos.y, width: w, height: h, maxWidth: 'none', pointerEvents: 'none' }}
            />
          )}
          {/* The avatar is round: dim what falls outside the circle. */}
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', boxShadow: '0 0 0 400px rgba(0,0,0,0.5)', border: '2px solid rgba(255,255,255,0.85)', pointerEvents: 'none' }} />
        </div>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' }}>
          <Ionicons name="remove" size={18} color={c.mute} onPress={() => zoomTo(zoom - 0.25)} accessibilityLabel="Zoom out" />
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            aria-label="Zoom"
            onChange={(e) => zoomTo(Number(e.currentTarget.value))}
            style={{ flex: 1, accentColor: c.acc, cursor: 'pointer' }}
          />
          <Ionicons name="add" size={18} color={c.mute} onPress={() => zoomTo(zoom + 0.25)} accessibilityLabel="Zoom in" />
        </View>
        <T mute size={12} style={{ textAlign: 'center' }}>Drag to move the photo. Zoom with the slider or your trackpad.</T>
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          <Btn label="Cancel" onPress={() => onDone(null)} style={{ flex: 1 }} />
          <Btn primary label="Use photo" onPress={save} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}
