import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { searchBuildings, type Building } from './search/searchBuildings';

interface SearchBoxProps {
  buildings: readonly Building[];
  emptyByBuilding: ReadonlyMap<string, number>;
  onSelect: (building: Building) => void;
}

/** 지도 위 바 가운데의 건물 검색 상자 */
export function SearchBox({ buildings, emptyByBuilding, onSelect }: SearchBoxProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const results = useMemo(() => searchBuildings(buildings, query), [buildings, query]);
  const showList = open && query.trim() !== '';

  function choose(building: Building) {
    setQuery(building.name);
    setOpen(false);
    onSelect(building);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      if (results[active]) choose(results[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="search-box">
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder="건물 검색 · 공대 7호관, 중도"
        aria-label="건물 검색"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
      />
      {showList && (
        <ul id={listId} className="search-results" role="listbox">
          {results.length === 0 ? (
            <li className="search-empty">일치하는 건물이 없습니다</li>
          ) : (
            results.map((building, index) => (
              <li
                key={building.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'active' : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  choose(building);
                  inputRef.current?.blur();
                }}
                onMouseEnter={() => setActive(index)}
              >
                {building.name}
                {emptyByBuilding.has(building.id) && (
                  <span className="search-availability">빈 강의실 {emptyByBuilding.get(building.id)}곳</span>
                )}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
