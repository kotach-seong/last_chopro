import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { ExpressionSpecification, FilterSpecification, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Vite가 maplibre를 미리 묶으면 기본 워커 경로가 깨지므로 워커 파일 주소를 직접 알려 줌.
// '?url'로 가져오면 개발 서버가 워커 안에 화면용 코드를 끼워 넣어 실패하므로 '?worker&url'을 씀
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import campus from './data/campusBoundary.json';
import type { Feature, FeatureCollection } from 'geojson';
import type { Building } from './search/searchBuildings';

maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

// OSM 좌표는 [위도, 경도], GeoJSON은 [경도, 위도] 순서
const RING = (campus.boundary as [number, number][]).map(([lat, lng]) => [lng, lat]);
const CAMPUS_POLYGON = { type: 'Polygon' as const, coordinates: [RING] };
const CAMPUS_BOUNDS = RING.reduce(
  (b, [lng, lat]) => b.extend([lng, lat]),
  new maplibregl.LngLatBounds(RING[0] as [number, number], RING[0] as [number, number]),
);

/** 한국어 이름이 있으면 한국어, 없으면 기본 이름 */
const KOREAN_NAME: ExpressionSpecification = ['coalesce', ['get', 'name:ko'], ['get', 'name']];

/**
 * 지도 스타일을 바꿔서 캠퍼스 경계 안쪽의 글자만 남깁니다.
 * 글자(symbol) 레이어마다 기존 조건에 "캠퍼스 다각형 안(within)" 조건을 더합니다.
 */
function keepLabelsInsideCampus(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      if (layer.type !== 'symbol') return layer;
      const within = ['within', CAMPUS_POLYGON] as ExpressionSpecification;
      // 이 스타일의 기존 조건은 모두 expression 문법이라 'all'로 묶을 수 있음
      const filter = (layer.filter ? ['all', layer.filter, within] : within) as FilterSpecification;
      const layout = { ...layer.layout };
      if (layout['text-field']) layout['text-field'] = KOREAN_NAME;
      return { ...layer, filter, layout };
    }),
  };
}

const FIT_PADDING = 24;

/**
 * 캠퍼스 전체가 꼭 맞게 보이는 화면을 "가장 멀리 본 화면"으로 정합니다.
 * 그보다 더 축소하거나, 그 범위 밖으로 끌고 나갈 수 없습니다.
 */
function lockToCampus(map: maplibregl.Map) {
  map.setMaxBounds(null);
  map.setMinZoom(null);
  const camera = map.cameraForBounds(CAMPUS_BOUNDS, { padding: FIT_PADDING });
  if (!camera || camera.zoom === undefined) return;
  map.jumpTo(camera);
  map.setMinZoom(camera.zoom);
  map.setMaxBounds(map.getBounds());
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

/** 선택한 건물을 지도 데이터 형태로 바꿉니다. */
function toFeature(building: Building): Feature {
  return {
    type: 'Feature',
    properties: { name: building.name },
    geometry: { type: 'MultiPolygon', coordinates: building.polygons },
  };
}

/** 건물 테두리 전체가 들어오는 범위 */
function boundsOf(building: Building): maplibregl.LngLatBounds {
  const bounds = new maplibregl.LngLatBounds(building.center, building.center);
  for (const polygon of building.polygons) for (const ring of polygon) for (const point of ring) bounds.extend(point);
  return bounds;
}

interface CampusMapProps {
  /** 검색 등으로 고른 건물. 지도가 그쪽으로 이동하고 강조 표시합니다. */
  selected: Building | null;
}

export function CampusMap({ selected }: CampusMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let map: maplibregl.Map | null = null;
    let cancelled = false;

    fetch(STYLE_URL)
      .then((res) => res.json() as Promise<StyleSpecification>)
      .then((style) => {
        if (cancelled || !containerRef.current) return;
        map = new maplibregl.Map({
          container: containerRef.current,
          style: keepLabelsInsideCampus(style),
          bounds: CAMPUS_BOUNDS,
          fitBoundsOptions: { padding: FIT_PADDING },
          maxZoom: 19,
          pitchWithRotate: false,
          dragRotate: false,
        });
        mapRef.current = map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
        map.on('error', (event) => console.error('지도 오류:', event.error));
        lockToCampus(map);
        // 창 크기가 바뀌면 "캠퍼스 전체 화면"도 달라지므로 다시 계산
        map.on('resize', () => lockToCampus(map!));
        if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = map;

        map.on('load', () => {
          const m = map!;
          m.addSource('campus', { type: 'geojson', data: CAMPUS_POLYGON });
          m.addLayer({ id: 'campus-fill', type: 'fill', source: 'campus', paint: { 'fill-color': '#1f4e9c', 'fill-opacity': 0.04 } });
          m.addLayer({ id: 'campus-outline', type: 'line', source: 'campus', paint: { 'line-color': '#1f4e9c', 'line-width': 2 } });

          m.addSource('selected-building', { type: 'geojson', data: EMPTY });
          m.addLayer({ id: 'selected-fill', type: 'fill', source: 'selected-building', paint: { 'fill-color': '#f08c00', 'fill-opacity': 0.45 } });
          m.addLayer({ id: 'selected-outline', type: 'line', source: 'selected-building', paint: { 'line-color': '#d9480f', 'line-width': 2.5 } });
          setReady(true);
        });
      })
      .catch((error) => console.error('지도 스타일을 불러오지 못했습니다.', error));

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // 고른 건물로 이동하고 강조
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const source = map.getSource('selected-building') as maplibregl.GeoJSONSource | undefined;
    source?.setData(selected ? toFeature(selected) : EMPTY);
    if (!selected) return;

    map.fitBounds(boundsOf(selected), { padding: 100, maxZoom: 17.5, duration: 800 });
    const popup = new maplibregl.Popup({ closeButton: false, offset: 8, className: 'building-popup' })
      .setLngLat(selected.center)
      .setText(selected.name)
      .addTo(map);
    return () => {
      popup.remove();
    };
  }, [ready, selected]);

  return <div ref={containerRef} className="campus-map" aria-label="전북대학교 전주캠퍼스 지도" />;
}
