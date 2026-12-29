import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Photo, PhotoKind } from '../api/album-api';
import { useAddPhotos, useDeletePhoto, usePhotos, usePhotoUrl } from '../hooks/queries';
import s from './photos.module.css';

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

function Thumb({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const url = usePhotoUrl(photo.id);
  return (
    <button type="button" className={s.thumb} onClick={onOpen} aria-label="Open picture">
      {url && <img src={url} alt="" />}
    </button>
  );
}

const sources: Record<PhotoKind, string> = {
  day: 'Added to the day',
  person: 'From a person',
  interaction: 'From an interaction',
  goal: 'From a goal',
  event: 'From an event',
};

/** How far a finger or mouse has to travel to count as a swipe. */
const SWIPE = 50;

/** One picture at a time. Move with the arrows, the arrow keys or a swipe. */
function Viewer({
  photos,
  index,
  onMove,
  onClose,
  onDelete,
}: {
  photos: Photo[];
  index: number;
  onMove: (index: number) => void;
  onClose: () => void;
  onDelete: (photo: Photo) => void;
}) {
  const photo = photos[index];
  const url = usePhotoUrl(photo?.id ?? '');
  const [confirming, setConfirming] = useState<string | null>(null);
  const from = useRef<number | null>(null);
  const step = useCallback(
    (by: number) => {
      const next = index + by;
      if (next >= 0 && next < photos.length) onMove(next);
    },
    [index, photos.length, onMove],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [step]);
  if (!photo) return null;
  return (
    <Dialog title="Picture" onClose={onClose}>
      <div
        className={s.stage}
        onPointerDown={(e) => {
          from.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (from.current === null) return;
          const moved = e.clientX - from.current;
          from.current = null;
          if (Math.abs(moved) > SWIPE) step(moved < 0 ? 1 : -1);
        }}
      >
        {url && <img className={s.full} src={url} alt="" draggable={false} />}
      </div>
      <div className={s.pager}>
        <Button
          icon
          aria-label="Previous picture"
          disabled={index === 0}
          onClick={() => {
            step(-1);
          }}
        >
          <ChevronLeft size={18} />
        </Button>
        <span>
          {index + 1} of {photos.length} · {sources[photo.kind]}
        </span>
        <Button
          icon
          aria-label="Next picture"
          disabled={index === photos.length - 1}
          onClick={() => {
            step(1);
          }}
        >
          <ChevronRight size={18} />
        </Button>
      </div>
      <DialogActions>
        <Button
          variant={confirming === photo.id ? 'danger' : 'ghost'}
          onClick={() => {
            if (confirming === photo.id) onDelete(photo);
            else setConfirming(photo.id);
          }}
        >
          <Trash2 size={16} />
          {confirming === photo.id ? 'Click again to delete for good' : 'Delete'}
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

function PendingThumb({ file, onRemove }: { file: File; onRemove?: () => void }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [file]);
  return (
    <button
      type="button"
      className={s.thumb}
      onClick={onRemove}
      aria-label={onRemove ? 'Remove picture' : 'Picture being sent'}
      {...(!onRemove && { inert: true, 'data-unsaved': true })}
    >
      {url && <img src={url} alt="" />}
    </button>
  );
}

/** Pictures for something that isn't saved yet: picked now, sent once it is. */
export function PendingPhotos({
  files,
  onChange,
}: {
  files: File[];
  onChange: (change: (files: File[]) => File[]) => void;
}) {
  const take = (list: FileList) => {
    const images = imagesIn(list);
    if (images.length > 0) onChange((now) => [...now, ...images]);
    return images.length > 0;
  };
  return (
    <Frame plain take={take}>
      {files.length ? (
        <>
          <div className={s.grid}>
            {files.map((file, i) => (
              <PendingThumb
                key={`${String(i)}-${file.name}`}
                file={file}
                onRemove={() => {
                  onChange((now) => now.filter((f) => f !== file));
                }}
              />
            ))}
          </div>
          <p className={s.empty}>Added when you save. Click one to take it out.</p>
        </>
      ) : (
        <p className={s.empty}>No pictures. Add, paste or drop some here.</p>
      )}
    </Frame>
  );
}

const imagesIn = (files: FileList) => [...files].filter((f) => TYPES.includes(f.type));

/** The heading with its Add button, and the area that takes pasted and dropped pictures. */
function Frame({
  plain,
  busy,
  take,
  children,
}: {
  plain: boolean | undefined;
  busy?: boolean;
  take: (files: FileList) => boolean;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <section
      className={plain ? s.plain : s.card}
      aria-label="Pictures"
      tabIndex={-1}
      onPaste={(e) => {
        if (take(e.clipboardData.files)) e.preventDefault();
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        take(e.dataTransfer.files);
      }}
    >
      <header className={s.head}>
        <h3>Pictures</h3>
        <Button
          disabled={busy}
          onClick={() => {
            input.current?.click();
          }}
        >
          <ImagePlus size={15} />
          {busy ? 'Adding…' : 'Add'}
        </Button>
        <input
          ref={input}
          type="file"
          accept={TYPES.join(',')}
          multiple
          hidden
          aria-label="Choose pictures"
          onChange={(e) => {
            if (e.target.files) take(e.target.files);
            e.target.value = '';
          }}
        />
      </header>
      {children}
    </section>
  );
}

interface Props {
  kind: PhotoKind;
  /** A date for a day, otherwise the id of the thing. */
  targetId: string;
  /** Without the card around it, for use inside a dialog. */
  plain?: boolean;
}

/** The pictures of one thing. Add them with the button, or paste or drop them here. */
export function Photos({ kind, targetId, plain }: Props) {
  const photos = usePhotos(kind, targetId);
  const add = useAddPhotos(kind, targetId);
  const remove = useDeletePhoto();
  const [open, setOpen] = useState<number | null>(null);
  // A person and a goal have no date of their own, so it is asked for.
  const dated = kind === 'person' || kind === 'goal';
  const today = new Date().toLocaleDateString('en-CA');
  const [date, setDate] = useState(today);

  // Shown from this device until the server has them.
  const sending = add.isPending ? add.variables.files : [];

  const take = (files: FileList) => {
    const images = imagesIn(files);
    if (images.length > 0) add.mutate({ files: images, date: dated ? date || today : undefined });
    return images.length > 0;
  };

  return (
    <Frame plain={plain} busy={add.isPending} take={take}>
      {dated && <DateField label="Date of the pictures you add" value={date} onChange={setDate} />}
      <ErrorNote error={photos.error ?? add.error ?? remove.error} />
      {photos.data?.length || sending.length ? (
        <div className={s.grid}>
          {photos.data?.map((photo, i) => (
            <Thumb
              key={photo.id}
              photo={photo}
              onOpen={() => {
                setOpen(i);
              }}
            />
          ))}
          {sending.map((file, i) => (
            <PendingThumb key={`${String(i)}-${file.name}`} file={file} />
          ))}
        </div>
      ) : (
        <p className={s.empty}>No pictures. Add, paste or drop some here.</p>
      )}
      {open !== null && photos.data?.length ? (
        <Viewer
          photos={photos.data}
          index={Math.min(open, photos.data.length - 1)}
          onMove={setOpen}
          onClose={() => {
            setOpen(null);
          }}
          onDelete={(photo) => {
            // The next one slides into its place.
            if (photos.data.length === 1) setOpen(null);
            remove.mutate(photo.id);
          }}
        />
      ) : null}
    </Frame>
  );
}
