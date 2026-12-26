import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { DocumentEditor } from '../components/DocumentEditor';
import { useSaveTemplate, useTemplate } from '../hooks/queries';
import s from './connect-pages.module.css';

/** The template that new people's notes start from. */
export function TemplatePage() {
  const template = useTemplate();
  const save = useSaveTemplate();
  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>Notes template</h1>
      <ErrorNote error={template.error} />
      {template.data !== undefined && (
        <DocumentEditor
          title="Template for new people"
          value={template.data}
          onSave={(text) => save.mutateAsync(text)}
        />
      )}
    </>
  );
}
