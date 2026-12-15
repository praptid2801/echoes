/**
 * The camera.
 *
 * "painter" stands exactly where the painter stood: the reference view.
 * "follow" keeps the active Drifter in view. A camera that only turns and zooms from the
 * painter's position sees projected art perfectly, so following is done mostly by panning
 * and zooming, with only a touch of sideways drift for depth (parallax). The view is
 * clamped so it never leaves the painted frame.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { ZoneDef } from '../zones/types';

export type CameraMode = 'painter' | 'follow';

const { degToRad, radToDeg, clamp, damp } = THREE.MathUtils;
const PAINT_ASPECT = 16 / 9;
/** how far past the painting's frame the view may reach (the surface's skirt hides it) */
const EDGE = 0.006;

export function CameraRig({
  def,
  mode,
  target,
  close,
}: {
  def: ZoneDef;
  mode: CameraMode;
  target: () => THREE.Vector3 | null;
  /** you are walking this Drifter yourself: stay close behind it, like a third-person game */
  close?: () => boolean;
}) {
  const { camera, size } = useThree();
  const s = useRef({ yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 });

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.near = 0.1;
    cam.far = 1200;
    cam.rotation.order = 'YXZ';
  }, [camera]);

  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    // the painter's half-angles (with the skirt), and the vertical fov that fills this screen
    const tanY = Math.tan(degToRad(def.optics.fovY) / 2);
    const tanX = tanY * PAINT_ASPECT;
    const fillTanY = aspect > PAINT_ASPECT ? tanX / aspect : tanY;

    if (mode === 'painter') {
      cam.position.set(0, 0, 0);
      cam.rotation.set(0, 0, 0);
      cam.fov = radToDeg(2 * Math.atan(fillTanY));
      cam.updateProjectionMatrix();
      return;
    }

    const st = s.current;
    const t = target();
    let wantYaw = 0, wantPitch = 0, wantZoom = 0.9, wantX = 0, wantY = 0;
    let tYaw = 0, tPitch = 0;
    if (t) {
      const dist = t.length();
      // zoom in on far Drifters so they stay readable (never past 1/0.7: the art would go soft)
      const far = clamp((dist - 4) / 16, 0, 1);
      const near = close?.() ?? false;
      // close: as near as the painting allows (0.7), so your Drifter fills the view
      wantZoom = near ? 0.72 - far * 0.02 : 0.88 - far * 0.18;
      const head = t.clone().setY(t.y + 0.7);
      tYaw = Math.atan2(-head.x, -head.z);
      tPitch = Math.atan2(head.y, Math.hypot(head.x, head.z));
      // aim past the middle, towards the Drifter (almost straight at it when close)
      const aim = near ? 0.9 : 0.6;
      wantYaw = tYaw * aim;
      wantPitch = tPitch * aim;
      // parallax: drift sideways with the Drifter, more when close, for a sense of depth
      const drift = near ? 0.7 : 0.4;
      wantX = clamp((t.x / Math.max(4, dist)) * drift, -def.cameraCone.x, def.cameraCone.x);
      wantY = clamp(0.03 + (t.y / Math.max(4, dist)) * drift * 0.5, -def.cameraCone.y, def.cameraCone.y);
    }
    // the active Drifter must always be in view: if the frame stops the camera turning far
    // enough, widen out instead (at full width the whole painting is in view)
    const limits = (zoom: number) => {
      const tanVy = fillTanY * zoom;
      const tanVx = tanVy * aspect;
      return {
        tanVx,
        tanVy,
        maxYaw: Math.max(0, Math.atan(tanX * (1 + EDGE)) - Math.atan(tanVx) - 0.004),
        maxPitch: Math.max(0, Math.atan(tanY * (1 + EDGE)) - Math.atan(tanVy) - 0.004),
      };
    };
    let zoom = wantZoom;
    for (; zoom < 1; zoom += 0.02) {
      const L = limits(zoom);
      const yaw = clamp(wantYaw, -L.maxYaw, L.maxYaw);
      const pitch = clamp(wantPitch, -L.maxPitch, L.maxPitch);
      if (!t || (Math.abs(tYaw - yaw) < Math.atan(L.tanVx) * 0.8 && Math.abs(tPitch - pitch) < Math.atan(L.tanVy) * 0.75)) break;
    }
    st.zoom = damp(st.zoom, Math.min(1, zoom), 1.8, dt);
    const L = limits(st.zoom);
    st.yaw = damp(st.yaw, clamp(wantYaw, -L.maxYaw, L.maxYaw), 2.2, dt);
    st.pitch = damp(st.pitch, clamp(wantPitch, -L.maxPitch, L.maxPitch), 2.2, dt);
    // never let damping carry the view past the frame
    st.yaw = clamp(st.yaw, -L.maxYaw, L.maxYaw);
    st.pitch = clamp(st.pitch, -L.maxPitch, L.maxPitch);
    st.x = damp(st.x, wantX, 1.5, dt);
    st.y = damp(st.y, wantY, 1.5, dt);
    const tanVy = L.tanVy;
    cam.position.set(st.x, st.y, 0);
    cam.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
    cam.fov = radToDeg(2 * Math.atan(tanVy));
    cam.updateProjectionMatrix();
  });
  return null;
}
