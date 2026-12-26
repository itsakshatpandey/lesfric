import { BarChart3, Tags, Timer } from 'lucide-react';
import type { CSSProperties } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { useCategories } from '../hooks/queries';
import { CategoriesPage, CategoryPage, NO_CATEGORY_PATH } from './CategoryPages';
import { StatsPage } from './StatsPage';
import { TrackerPage } from './TrackerPage';
import s from './layout.module.css';

/** Chronicle: a sidebar with the time tracker, statistics and categories. */
export function ChroniclePage() {
  const categories = useCategories();
  const link = s.link ?? '';
  return (
    <div className={s.layout}>
      <aside className={s.side}>
        <nav aria-label="Chronicle">
          <NavLink to="/chronicle" end className={link}>
            <Timer size={18} />
            Tracker
          </NavLink>
          <NavLink to="/chronicle/stats" className={link}>
            <BarChart3 size={18} />
            Statistics
          </NavLink>
          <NavLink to="/chronicle/categories" end className={link}>
            <Tags size={18} />
            Categories
          </NavLink>
          <div className={s.sub}>
            {categories.data
              ?.filter((c) => !c.archived)
              .map((c) => (
                <NavLink key={c.id} to={`/chronicle/categories/${c.id}`} className={link}>
                  <i style={{ '--color': categoryColors[c.color] } as CSSProperties} />
                  <span>{c.name}</span>
                </NavLink>
              ))}
            <NavLink to={`/chronicle/categories/${NO_CATEGORY_PATH}`} className={link}>
              <i style={{ '--color': NO_CATEGORY } as CSSProperties} />
              <span>No category</span>
            </NavLink>
          </div>
        </nav>
      </aside>
      <div className={s.content}>
        <Routes>
          <Route index element={<TrackerPage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="categories/:id" element={<CategoryPage />} />
          <Route path="*" element={<Navigate to="/chronicle" replace />} />
        </Routes>
      </div>
    </div>
  );
}
