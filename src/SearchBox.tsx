import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { searchBuildings, type Building } from './search/searchBuildings';

interface SearchBoxProps {
  buildings: readonly Building[];
  onSelect: (building: Building) => void;
}

/** 지도 오른쪽 위 건물 검색 상자 */
export function SearchBox({ buildings, onSelect }: SearchBoxProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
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
        type="search"
        value={query}
        placeholder="건물 검색 (예: 공대 7호관, 중도)"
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
                // blur보다 먼저 실행되도록 mousedown에서 선택
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(building);
                }}
                onMouseEnter={() => setActive(index)}
              >
                {building.name}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
