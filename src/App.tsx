import { CampusMap } from './CampusMap';

export function App() {
  return (
    <div className="app">
      <header className="header">
        <h1>전북대 빈 강의실</h1>
        <span className="subtitle">전주캠퍼스 · 비공식 학생 프로젝트</span>
      </header>
      <main className="map-area">
        <CampusMap />
      </main>
    </div>
  );
}
