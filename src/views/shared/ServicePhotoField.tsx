import { useEffect, useId, useMemo, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { resolveApiAssetUrl } from "../../api/axios";
import { servicePhotoProblem, type ServicePhotoChange } from "../../utils/servicePhoto";

/**
 * Photo picker for the service form. It only records the choice; the page
 * uploads it after the service itself is saved (see saveServicePhoto).
 */
export default function ServicePhotoField({
  currentImage,
  value,
  onChange,
}: {
  currentImage?: string | null;
  value: ServicePhotoChange;
  onChange: (next: ServicePhotoChange) => void;
}) {
  const inputId = useId();
  const [problem, setProblem] = useState("");
  const [failedSrc, setFailedSrc] = useState("");

  const fileUrl = useMemo(() => (value.file ? URL.createObjectURL(value.file) : ""), [value.file]);
  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);

  const preview = fileUrl || (!value.remove && currentImage ? resolveApiAssetUrl(currentImage) : "");
  const showPreview = !!preview && preview !== failedSrc;

  const choose = (file: File | undefined) => {
    if (!file) return;
    const reason = servicePhotoProblem(file);
    setProblem(reason);
    if (!reason) onChange({ file, remove: false });
  };

  return (
    <div>
      <span className="mb-1.5 block text-xs font-semibold text-slate-700">
        Service Photo <span className="font-normal text-slate-400">(optional · JPG, PNG or WEBP, up to 5 MB)</span>
      </span>
      <div className="flex items-center gap-4 rounded-lg border border-dashed border-slate-300 p-3">
        <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 text-slate-400">
          {showPreview ? (
            <img src={preview} alt="Service photo preview" onError={() => setFailedSrc(preview)} className="h-full w-full object-cover" />
          ) : (
            <ImagePlus size={24} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <label
              htmlFor={inputId}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {preview ? "Change photo" : "Upload photo"}
            </label>
            <input
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Service photo"
              onChange={(event) => {
                choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            {preview && (
              <button
                type="button"
                onClick={() => { setProblem(""); onChange({ file: null, remove: !!currentImage }); }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <Trash2 size={13} aria-hidden="true" /> Remove
              </button>
            )}
          </div>
          <p className="truncate text-xs text-slate-500">
            {value.file ? value.file.name : value.remove ? "The photo will be removed when you save." : preview ? "Current photo" : "No photo yet"}
          </p>
          {problem && <p role="alert" className="text-xs font-medium text-rose-600">{problem}</p>}
        </div>
      </div>
    </div>
  );
}
