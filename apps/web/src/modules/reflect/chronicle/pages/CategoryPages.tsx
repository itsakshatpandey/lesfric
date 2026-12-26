import { Navigate, useParams } from 'react-router';
import { CategoriesView } from '../components/CategoriesView';
import { Stats } from '../components/Stats';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { useCategories } from '../hooks/queries';
import s from './layout.module.css';

export function CategoriesPage() {
  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>Categories</h1>
      <CategoriesView />
    </>
  );
}

export const NO_CATEGORY_PATH = 'none';

export function CategoryPage() {
  const { id } = useParams();
  const categories = useCategories();
  if (id === NO_CATEGORY_PATH) {
    return (
      <>
        <h1 className={`${s.title ?? ''} rise`}>
          <i style={{ background: NO_CATEGORY }} />
          No category
        </h1>
        <Stats key={NO_CATEGORY_PATH} categoryId={null} />
      </>
    );
  }
  if (!categories.data) return null;
  const category = categories.data.find((c) => c.id === id);
  if (!category) return <Navigate to="/chronicle/categories" replace />;
  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>
        <i style={{ background: categoryColors[category.color] }} />
        {category.name}
      </h1>
      {/* Keyed, so the period and grouping start fresh for each category. */}
      <Stats key={category.id} categoryId={category.id} />
    </>
  );
}
