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
/** 지도 위에 떠 있는 바(약 56px + 여백)에 가리지 않도록 위쪽은 더 비움 */
const topPadding = (height: number) => Math.min(84, height * 0.25);

/**
 * 캠퍼스 전체가 꼭 맞게 보이는 화면을 "가장 멀리 본 화면"으로 정합니다.
 * 그보다 더 축소하거나, 그 범위 밖으로 끌고 나갈 수 없습니다.
 */
function lockToCampus(map: maplibregl.Map) {
  map.setMaxBounds(null);
  map.setMinZoom(null);
  const top = topPadding(map.getContainer().clientHeight);
  const camera = map.cameraForBounds(CAMPUS_BOUNDS, { padding: { top, bottom: FIT_PADDING, left: FIT_PADDING, right: FIT_PADDING } });
  if (!camera || camera.zoom === undefined) return;
  map.jumpTo(camera);
  map.setMinZoom(camera.zoom);
  map.setMaxBounds(map.getBounds());
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };
const BUILDING_LAYER = 'buildings-fill';

function showBuilding(map: maplibregl.Map, building: Building, duration: number) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const side = Math.min(36, width * 0.15);
  map.fitBounds(boundsOf(building), {
    padding: { top: topPadding(height), bottom: Math.min(42, height * 0.18), left: side, right: side },
    maxZoom: 17.5,
    duration,
  });
}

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
  /** 지도에 그릴(클릭할 수 있는) 건물들 */
  buildings: readonly Building[];
  /** 시간표가 연결된 건물 id. 해당 건물을 조금 더 진하게 표시합니다. */
  buildingsWithRooms: ReadonlySet<string>;
  /** 검색이나 클릭으로 고른 건물. 지도가 그쪽으로 이동하고 강조 표시합니다. */
  selected: Building | null;
  onSelect: (building: Building) => void;
}

export function CampusMap({ buildings, buildingsWithRooms, selected, onSelect }: CampusMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // 지도는 한 번만 만들기 때문에, 클릭 처리에서 항상 최신 값을 쓰도록 ref에 담아 둠
  const latest = useRef({ buildings, buildingsWithRooms, selected, onSelect });
  latest.current = { buildings, buildingsWithRooms, selected, onSelect };

  useEffect(() => {
    if (!containerRef.current) return;
    let map: maplibregl.Map | null = null;
    let cancelled = false;
    const controller = new AbortController();

    fetch(STYLE_URL, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`지도 스타일 요청 실패 (${res.status})`);
        return res.json() as Promise<StyleSpecification>;
      })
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
          // 비공식 표시를 지도 출처 표기 줄에 함께 둠 (좁은 화면에서 따로 두면 겹침)
          attributionControl: { customAttribution: '비공식 학생 프로젝트' },
        });
        mapRef.current = map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
        map.on('error', (event) => console.error('지도 오류:', event.error));
        lockToCampus(map);
        // 패널이 열리거나 화면 크기가 바뀌면 새 지도 영역에 맞춰 다시 배치
        map.on('resize', () => {
          const current = map!;
          lockToCampus(current);
          if (latest.current.selected) showBuilding(current, latest.current.selected, 0);
        });
        if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = map;

        map.on('load', () => {
          const m = map!;
          m.addSource('campus', { type: 'geojson', data: CAMPUS_POLYGON });
          m.addLayer({ id: 'campus-fill', type: 'fill', source: 'campus', paint: { 'fill-color': '#111111', 'fill-opacity': 0.04 } });
          m.addLayer({ id: 'campus-outline', type: 'line', source: 'campus', paint: { 'line-color': '#111111', 'line-width': 2 } });

          // 건물 클릭 영역. 강의실이 있는 건물은 진하게 칠해 누를 수 있다는 걸 보여 줌
          m.addSource('buildings', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: latest.current.buildings.map((b) => ({ ...toFeature(b), properties: { id: b.id, name: b.name, hasRooms: latest.current.buildingsWithRooms.has(b.id) } })),
            },
          });
          m.addLayer({
            id: BUILDING_LAYER,
            type: 'fill',
            source: 'buildings',
            paint: { 'fill-color': '#111111', 'fill-opacity': ['case', ['get', 'hasRooms'], 0.28, 0.03] },
          });
          m.addSource('selected-building', { type: 'geojson', data: EMPTY });
          m.addLayer({ id: 'selected-fill', type: 'fill', source: 'selected-building', paint: { 'fill-color': '#000000', 'fill-opacity': 0.7 } });
          m.addLayer({ id: 'selected-outline', type: 'line', source: 'selected-building', paint: { 'line-color': '#000000', 'line-width': 2.5 } });

          m.on('click', BUILDING_LAYER, (event) => {
            const id = event.features?.[0]?.properties.id;
            const building = latest.current.buildings.find((b) => b.id === id);
            if (building) latest.current.onSelect(building);
          });
          m.on('mouseenter', BUILDING_LAYER, () => { m.getCanvas().style.cursor = 'pointer'; });
          m.on('mouseleave', BUILDING_LAYER, () => { m.getCanvas().style.cursor = ''; });
          setReady(true);
        });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('지도 스타일을 불러오지 못했습니다.', error);
        setLoadFailed(true);
      });

    return () => {
      cancelled = true;
      controller.abort();
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // 고른 건물로 이동하고 강조
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const source = map.getSource<maplibregl.GeoJSONSource>('selected-building');
    source?.setData(selected ? toFeature(selected) : EMPTY);
    if (!selected) return;

    showBuilding(map, selected, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500);
    const popup = new maplibregl.Popup({ closeButton: false, offset: 8, className: 'building-popup' })
      .setLngLat(selected.center)
      .setText(selected.name)
      .addTo(map);
    return () => {
      popup.remove();
    };
  }, [ready, selected]);

  return (
    <>
      <div ref={containerRef} className="campus-map" aria-label="전북대학교 전주캠퍼스 지도" />
      {!ready && (
        <p className="map-message" role="status">
          {loadFailed ? '지도를 불러오지 못했습니다. 건물 검색은 사용할 수 있습니다.' : '지도를 불러오는 중…'}
        </p>
      )}
    </>
  );
}
