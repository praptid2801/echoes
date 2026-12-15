/** Debug overlay (?routes=1): the walkable routes as bright dots on the painted ground. */
import { useMemo } from 'react';
import * as THREE from 'three';
import type { Route } from '../diorama/routes';

export function RouteDebug({ routes }: { routes: Route[] }) {
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (const r of routes) for (let i = 0; i < r.points.length; i += 2) pts.push(r.points[i].clone().setY(r.points[i].y + 0.05));
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [routes]);
  return (
    <points geometry={geo} renderOrder={30}>
      <pointsMaterial color="#ff3cf0" size={7} sizeAttenuation={false} depthTest={false} transparent />
    </points>
  );
}
