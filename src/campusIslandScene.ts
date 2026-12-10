import earcut from 'earcut';
import campusBoundary from './data/campusBoundary.json';
import campusBuildings from './data/campusBuildings.json';

type Point = readonly [number, number];
type Ring = readonly Point[];
type Project = (point: Point, height: number) => Point;

export interface IslandView {
  yaw: number;
  elevation: number;
}

export const INITIAL_VIEW: IslandView = { yaw: -0.24, elevation: 0.72 };

export function turnIsland(view: IslandView, dx: number, dy: number): IslandView {
  return { yaw: view.yaw + dx * 0.008, elevation: Math.max(0.42, Math.min(1.25, view.elevation - dy * 0.006)) };
}

const latitudes = campusBoundary.boundary.map(([lat]) => lat);
const longitudes = campusBoundary.boundary.map(([, lng]) => lng);
const originLat = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
const originLng = (Math.min(...longitudes) + Math.max(...longitudes)) / 2;
const metersPerDegreeLng = 111_320 * Math.cos(originLat * Math.PI / 180);

function groundPoint(lng: number, lat: number): Point {
  return [(lng - originLng) * metersPerDegreeLng, (originLat - lat) * 111_320];
}

/** 경계 좌표는 위도·경도, 건물 좌표는 경도·위도 순서입니다. */
const land = campusBoundary.boundary.slice(0, -1).map(([lat, lng]) => groundPoint(lng, lat));
const rockShelf: Ring = land.map(([x, y]) => [x * 0.99, y * 0.99]);
const bottom: Ring = land.map(([x, y]) => [x * 0.82, y * 0.82]);

function contains([x, y]: Point, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, previous = ring.length - 1; i < ring.length; previous = i++) {
    const [ax, ay] = ring[previous];
    const [bx, by] = ring[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

function signedArea(ring: Ring): number {
  return ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + x * nextY - y * nextX;
  }, 0) / 2;
}

const landWinding = Math.sign(signedArea(land));

const buildings = campusBuildings.buildings.flatMap((building) => {
  const center = groundPoint(building.center[0], building.center[1]);
  if (!contains(center, land)) return [];
  return building.polygons.map((polygon) => {
    const rings = polygon.map((ring) => {
      const points = ring.slice(0, -1).map(([lng, lat]) => groundPoint(lng, lat));
      return { points, area: signedArea(points) };
    });
    // 건물 높이는 지도 데이터에 없으므로 면적에 따라 시각적으로 구분합니다.
    const height = Math.min(39, 11 + Math.sqrt(Math.abs(rings[0].area)) * 0.36);
    return { rings, center, height };
  });
});

function trace(context: CanvasRenderingContext2D, ring: Ring) {
  context.moveTo(...ring[0]);
  for (const point of ring.slice(1)) context.lineTo(...point);
  context.closePath();
}

function drawSides(
  context: CanvasRenderingContext2D,
  top: Ring,
  lower: Ring,
  winding: number,
  light: number,
) {
  const sides = top.map((a, i) => {
    const next = (i + 1) % top.length;
    const b = top[next];
    return { a, b, i, next, depth: (a[1] + b[1]) / 2 };
  }).filter(({ a, b }) => (a[0] - b[0]) * winding > 0.05);

  sides.sort((a, b) => a.depth - b.depth);
  for (const { a, b, i, next } of sides) {
    const dy = b[1] - a[1];
    const shade = Math.round(light + 15 * dy / Math.hypot(b[0] - a[0], dy));
    context.beginPath();
    trace(context, [a, b, lower[next], lower[i]]);
    context.fillStyle = `rgb(${shade} ${shade} ${shade + 2})`;
    context.fill();
  }
}

function frameView(width: number, height: number, view: IslandView) {
  const sinYaw = Math.sin(view.yaw);
  const cosYaw = Math.cos(view.yaw);
  const sinElevation = Math.sin(view.elevation);
  const cosElevation = Math.cos(view.elevation);
  const depth = ([x, y]: Point) => x * sinYaw + y * cosYaw;
  const horizontal = ([x, y]: Point) => x * cosYaw - y * sinYaw;
  const projectView: Project = (point, z) => [horizontal(point), depth(point) * sinElevation - z * cosElevation];

  const footprint = [...land.map((p) => projectView(p, 42)), ...bottom.map((p) => projectView(p, -230))];
  const xs = footprint.map(([x]) => x);
  const ys = footprint.map(([, y]) => y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottomEdge = Math.max(...ys);
  const scale = Math.min((width - 28) / (right - left), (height - 37) / (bottomEdge - top));
  const xOffset = (left + right) / 2;
  const yOffset = (top + bottomEdge) / 2;
  return { sinYaw, cosYaw, sinElevation, cosElevation, depth, projectView, scale, xOffset, yOffset };
}

/** WebGL을 사용할 수 없는 환경에서도 같은 지형을 표시합니다. */
function drawCampusIsland(context: CanvasRenderingContext2D, width: number, height: number, view: IslandView) {
  const { depth, projectView, scale, xOffset, yOffset } = frameView(width, height, view);
  const project: Project = (point, z) => {
    const [x, y] = projectView(point, z);
    return [width / 2 + (x - xOffset) * scale, height / 2 + (y - yOffset) * scale];
  };

  context.clearRect(0, 0, width, height);
  const surface = land.map((point) => project(point, 0));
  const shelf = rockShelf.map((point) => project(point, -42));
  drawSides(context, shelf, bottom.map((point) => project(point, -230)), landWinding, 28);
  drawSides(context, surface, shelf, landWinding, 69);

  const ground = context.createLinearGradient(width * 0.2, height * 0.13, width * 0.7, height * 0.86);
  ground.addColorStop(0, '#4a4a4c');
  ground.addColorStop(1, '#242426');
  context.beginPath();
  trace(context, surface);
  context.fillStyle = ground;
  context.fill();
  context.strokeStyle = '#b1b1b3';
  context.lineWidth = 1.2;
  context.lineJoin = 'round';
  context.stroke();

  const orderedBuildings = [...buildings].sort((a, b) => depth(a.center) - depth(b.center));
  for (const { rings, height: buildingHeight } of orderedBuildings) {
    const roofs = rings.map(({ points, area }) => {
      const roof = points.map((point) => project(point, buildingHeight));
      drawSides(context, roof, points.map((point) => project(point, 0)), Math.sign(area), 108);
      return roof;
    });
    context.beginPath();
    for (const roof of roofs) trace(context, roof);
    context.fillStyle = '#c6c6c8';
    context.fill('evenodd');
    context.strokeStyle = '#757578';
    context.lineWidth = 0.6;
    context.stroke();
  }
}

function buildMesh() {
  const vertices: number[] = [];
  const vertex = ([x, y]: Point, height: number, shade: number) => vertices.push(x, y, height, shade / 255);

  function face(rings: readonly Ring[], height: number, shade: (point: Point) => number) {
    const points: Point[] = [];
    const holes: number[] = [];
    for (const ring of rings) {
      if (points.length) holes.push(points.length);
      points.push(...ring);
    }
    const indices = earcut(points.flat(), holes, 2);
    for (const index of indices) vertex(points[index], height, shade(points[index]));
  }

  function walls(upper: Ring, lower: Ring, upperHeight: number, lowerHeight: number, light: number) {
    for (let i = 0; i < upper.length; i++) {
      const next = (i + 1) % upper.length;
      const a = upper[i];
      const b = upper[next];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const shade = light + 17 * Math.cos(angle - 0.9);
      vertex(a, upperHeight, shade);
      vertex(b, upperHeight, shade);
      vertex(lower[next], lowerHeight, shade);
      vertex(a, upperHeight, shade);
      vertex(lower[next], lowerHeight, shade);
      vertex(lower[i], lowerHeight, shade);
    }
  }

  walls(rockShelf, bottom, -42, -230, 30);
  walls(land, rockShelf, 0, -42, 66);
  face([land], 0, ([x, y]) => 56 - x / 150 - y / 80);
  for (const { rings, height } of buildings) {
    const footprints = rings.map(({ points }) => points);
    for (const ring of footprints) walls(ring, ring, height, 0, 110);
    face(footprints, height, () => 198);
  }

  const triangularVertices = vertices.length / 4;
  land.forEach((point, i) => {
    vertex(point, 0.6, 176);
    vertex(land[(i + 1) % land.length], 0.6, 176);
  });
  return { vertices: new Float32Array(vertices), triangularVertices };
}

const mesh = buildMesh();

const VERTEX_SHADER = `
attribute vec4 positionAndShade;
uniform vec4 rotation;
uniform vec2 offset;
uniform vec2 scale;
varying lowp float shade;

void main() {
  vec3 p = positionAndShade.xyz;
  float x = p.x * rotation.x - p.y * rotation.y;
  float depth = p.x * rotation.y + p.y * rotation.x;
  float y = depth * rotation.w - p.z * rotation.z;
  float cameraDepth = -(depth * rotation.z + p.z * rotation.w) * 0.0005;
  gl_Position = vec4((vec2(x, -y) - offset) * scale, cameraDepth, 1.0);
  shade = positionAndShade.w;
}`;

const FRAGMENT_SHADER = `
precision mediump float;
varying lowp float shade;

void main() {
  gl_FragColor = vec4(shade, shade, shade + 0.006, 1.0);
}`;

function compileShader(gl: WebGLRenderingContext, kind: number, source: string): WebGLShader {
  const shader = gl.createShader(kind);
  if (!shader) throw new Error('섬 셰이더를 만들 수 없습니다.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`섬 셰이더를 빌드하지 못했습니다. ${info ?? ''}`);
  }
  return shader;
}

/** 삼각형 좌표는 한 번만 보내고 프레임마다 시점과 배율만 바꿉니다. */
export function createIslandRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, desynchronized: true });
  if (!gl) {
    const context = canvas.getContext('2d', { desynchronized: true });
    if (!context) return;
    return {
      draw(width: number, height: number, ratio: number, view: IslandView) {
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawCampusIsland(context, width, height, view);
      },
      dispose() {},
    };
  }

  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!program || !buffer) return;
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    return;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  const coordinate = gl.getAttribLocation(program, 'positionAndShade');
  gl.enableVertexAttribArray(coordinate);
  gl.vertexAttribPointer(coordinate, 4, gl.FLOAT, false, 0, 0);
  const rotation = gl.getUniformLocation(program, 'rotation');
  const offset = gl.getUniformLocation(program, 'offset');
  const scale = gl.getUniformLocation(program, 'scale');
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw(width: number, height: number, _ratio: number, view: IslandView) {
      const frame = frameView(width, height, view);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(rotation, frame.cosYaw, frame.sinYaw, frame.cosElevation, frame.sinElevation);
      gl.uniform2f(offset, frame.xOffset, -frame.yOffset);
      gl.uniform2f(scale, 2 * frame.scale / width, 2 * frame.scale / height);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.triangularVertices);
      gl.drawArrays(gl.LINES, mesh.triangularVertices, mesh.vertices.length / 4 - mesh.triangularVertices);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
