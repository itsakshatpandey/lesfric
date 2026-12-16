import { ApiError } from '../http/client';
import s from './ui.module.css';

interface Issue {
  path?: (string | number)[];
  message: string;
}

/** Shows an error from the API in plain words, including field-level validation messages. */
export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : 'Something went wrong';
  const details = error instanceof ApiError ? (error.details as { issues?: Issue[] }) : undefined;
  return (
    <div className={s.error} role="alert">
      {message}
      {details?.issues && (
        <ul>
          {details.issues.map((issue, i) => (
            <li key={i}>
              {issue.path?.length ? `${issue.path.join('.')}: ` : ''}
              {issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
