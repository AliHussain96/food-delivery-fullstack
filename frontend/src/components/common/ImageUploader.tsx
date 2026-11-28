"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";

import {
  CloudUpload,
  ImagePlus,
  ImageIcon,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Link2,
  X,
} from "lucide-react";

import {
  uploadImage,
  validateImage,
} from "../../services/imageUploadService";

import type {
  ImageCategory,
  ImageValue,
} from "../../types/imageUpload";

interface ImageUploaderProps {
  category: ImageCategory;

  value: ImageValue;

  onChange: (value: ImageValue) => void;

  onBusyChange?: (busy: boolean) => void;

  label?: string;

  disabled?: boolean;
}

type UploadMode = "file" | "url";

function formatFileSize(
  bytes: number,
): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(
    bytes /
    (1024 * 1024)
  ).toFixed(2)} MB`;
}

function isValidImageUrl(
  value: string,
): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" ||
      url.protocol === "http:"
    );
  } catch {
    return false;
  }
}

export default function ImageUploader({
  category,
  value,
  onChange,
  onBusyChange,
  label = "Image",
  disabled = false,
}: ImageUploaderProps) {
  const inputId = useId();

  const fileInputRef =
    useRef<HTMLInputElement>(null);

  const requestRef =
    useRef<AbortController | null>(null);

  const [mode, setMode] =
    useState<UploadMode>(
      value.url && !value.publicId
        ? "url"
        : "file",
    );

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const [preview, setPreview] =
    useState("");

  const [urlDraft, setUrlDraft] = useState({ source: value.url || "", text: value.url || "" });
  const urlInput = urlDraft.source === (value.url || "") ? urlDraft.text : value.url || "";
  function setUrlInput(text: string) { setUrlDraft({ source: value.url || "", text }); }

  const [uploading, setUploading] =
    useState(false);

  const [dragging, setDragging] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [failedPreview, setFailedPreview] = useState<string | null>(null);
  const displayedImage = selectedFile ? preview : value.url;
  const previewError = Boolean(displayedImage) && failedPreview === displayedImage;
  function setPreviewError(failed: boolean) { setFailedPreview(failed ? displayedImage || null : null); }

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  // Cancel pending frontend request
  // when the component unmounts
  useEffect(() => {
    return () => {
      const controller = requestRef.current;

      requestRef.current = null;

      controller?.abort();
    };
  }, []);

  // Notify the parent form about upload state
  useEffect(() => {
    onBusyChange?.(
      uploading || selectedFile !== null,
    );
  }, [
    uploading,
    selectedFile,
    onBusyChange,
  ]);



  function clearSelectedFile() {
    setSelectedFile(null);
    setPreview("");
    setPreviewError(false);
  }

  function resetFileInput() {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileSelection(
    file: File,
  ) {
    if (disabled || uploading) {
      return;
    }

    setError("");
    setSuccess("");

    const validationError =
      validateImage(file);

    if (validationError) {
      setError(validationError);

      resetFileInput();

      return;
    }

    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
    setPreviewError(false);
  }

  function handleInputChange(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file =
      event.target.files?.[0];

    if (file) {
      handleFileSelection(file);
    }

    resetFileInput();
  }

  function handleDragOver(
    event: DragEvent<HTMLDivElement>,
  ) {
    event.preventDefault();

    if (!disabled && !uploading) {
      setDragging(true);
    }
  }

  function handleDragLeave(
    event: DragEvent<HTMLDivElement>,
  ) {
    event.preventDefault();

    setDragging(false);
  }

  function handleDrop(
    event: DragEvent<HTMLDivElement>,
  ) {
    event.preventDefault();

    setDragging(false);

    if (disabled || uploading) {
      return;
    }

    if (event.dataTransfer.files.length > 1) {
      setError(
        "Please select only one image.",
      );

      return;
    }

    const file =
      event.dataTransfer.files[0];

    if (file) {
      handleFileSelection(file);
    }
  }

  async function handleUpload() {
    if (
      !selectedFile ||
      disabled ||
      requestRef.current
    ) {
      return;
    }

    const controller =
      new AbortController();

    requestRef.current = controller;

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      const result = await uploadImage(
        selectedFile,
        category,
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      // Pass uploaded image to parent form
      onChange({
        url: result.url,
        publicId: result.publicId,
        imageId: result.imageId,
      });

      clearSelectedFile();

      resetFileInput();

      setSuccess(
        "Image uploaded successfully.",
      );
    } catch (error) {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setError(
        error instanceof Error
          ? error.message
          : "Unable to upload image.",
      );
    } finally {
      if (
        requestRef.current === controller
      ) {
        requestRef.current = null;

        setUploading(false);
      }
    }
  }

  function handleCancelUpload() {
    const controller =
      requestRef.current;

    requestRef.current = null;

    controller?.abort();

    setUploading(false);

    setError(
      "Upload request cancelled. You can retry.",
    );
  }

  function handleRemoveSelection() {
    if (uploading || disabled) {
      return;
    }

    clearSelectedFile();
    setError("");
    setSuccess("");

    resetFileInput();
  }

  function handleRemoveImage() {
    if (uploading || disabled) {
      return;
    }

    clearSelectedFile();
    setUrlInput("");
    setError("");
    setSuccess("");

    onChange({
      url: "",
    });

    resetFileInput();
  }

  function handleApplyUrl() {
    if (uploading || disabled) {
      return;
    }

    const trimmedUrl =
      urlInput.trim();

    if (!isValidImageUrl(trimmedUrl)) {
      setError(
        "Please enter a valid HTTP or HTTPS image URL.",
      );

      setSuccess("");

      return;
    }

    clearSelectedFile();

    // Preserve metadata if the URL is unchanged
    if (trimmedUrl !== value.url) {
      onChange({
        url: trimmedUrl,
      });
    }

    setError("");

    setSuccess(
      "Image URL selected.",
    );
  }

  function handleModeChange(
    nextMode: UploadMode,
  ) {
    if (uploading || disabled) {
      return;
    }

    setMode(nextMode);
    clearSelectedFile();
    setDragging(false);
    setError("");
    setSuccess("");

    setUrlInput(value.url || "");

    resetFileInput();
  }



  const isDisabled =
    disabled || uploading;

  return (
    <div className="space-y-4">

      {/* Component label */}
      <div>
        <label
          htmlFor={inputId}
          className="text-sm font-semibold text-gray-800"
        >
          {label}
        </label>

        <p className="mt-1 text-xs text-gray-500">
          Upload an image or provide an existing image URL.
        </p>
      </div>

      {/* Upload mode selector */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-gray-100 p-1">

        <button
          type="button"
          disabled={isDisabled}
          onClick={() =>
            handleModeChange("file")
          }
          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-3 text-sm font-medium transition ${
            mode === "file"
              ? "bg-white text-orange-600 shadow-sm"
              : "text-gray-600 hover:text-gray-900"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <CloudUpload size={18} />

          Upload Image
        </button>

        <button
          type="button"
          disabled={isDisabled}
          onClick={() =>
            handleModeChange("url")
          }
          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-3 text-sm font-medium transition ${
            mode === "url"
              ? "bg-white text-orange-600 shadow-sm"
              : "text-gray-600 hover:text-gray-900"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <Link2 size={18} />

          Image URL
        </button>

      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={isDisabled}
        onChange={handleInputChange}
        className="hidden"
      />

      {/* File upload mode */}
      {mode === "file" && (
        <div className="space-y-4">

          {/* Drag and drop area */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition ${
              dragging
                ? "border-orange-500 bg-orange-100"
                : "border-orange-200 bg-orange-50 hover:border-orange-400"
            } ${
              isDisabled
                ? "opacity-60"
                : ""
            }`}
          >
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-orange-100">

              <CloudUpload
                size={32}
                className="text-orange-500"
              />

            </div>

            <h3 className="font-semibold text-gray-900">
              Drag and drop your image here
            </h3>

            <p className="mt-2 text-sm text-gray-500">
              JPG, PNG or WebP
            </p>

            <p className="mt-1 text-xs text-gray-500">
              Maximum file size: 5 MB
            </p>

            <button
              type="button"
              disabled={isDisabled}
              onClick={() =>
                fileInputRef.current?.click()
              }
              className="mx-auto mt-4 flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImagePlus size={18} />

              {selectedFile || value.url
                ? "Choose Another Image"
                : "Choose Image"}
            </button>
          </div>

          {/* Selected file information */}
          {selectedFile && (
            <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">

              <div className="rounded-lg bg-orange-50 p-3">

                <ImageIcon
                  size={24}
                  className="text-orange-500"
                />

              </div>

              <div className="min-w-0 flex-1">

                <p className="truncate text-sm font-semibold text-gray-900">
                  {selectedFile.name}
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  {formatFileSize(
                    selectedFile.size,
                  )}
                </p>

              </div>

              <button
                type="button"
                disabled={isDisabled}
                onClick={
                  handleRemoveSelection
                }
                aria-label="Remove selected file"
                className="rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 size={18} />
              </button>

            </div>
          )}

        </div>
      )}

      {/* External URL mode */}
      {mode === "url" && (
        <div className="space-y-3">

          <label className="text-sm font-medium text-gray-700">
            Image URL
          </label>

          <input
            type="url"
            value={urlInput}
            disabled={isDisabled}
            onChange={(event) => {
              setUrlInput(
                event.target.value,
              );

              setError("");
              setSuccess("");
            }}
            placeholder="https://example.com/image.jpg"
            className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          />

          <button
            type="button"
            disabled={
              isDisabled ||
              !urlInput.trim()
            }
            onClick={handleApplyUrl}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Link2 size={18} />

            Apply Image URL
          </button>

        </div>
      )}

      {/* Image preview */}
      {displayedImage && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">

          <div className="relative flex h-56 items-center justify-center bg-gray-100 sm:h-64">

            {previewError ? (
              <div className="p-6 text-center">

                <ImageIcon
                  size={40}
                  className="mx-auto text-gray-400"
                />

                <p className="mt-2 text-sm text-gray-500">
                  Unable to display image preview.
                </p>

              </div>
            ) : (
              // Supports local blob previews
              // and arbitrary external image URLs
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayedImage}
                alt={`${label} preview`}
                onError={() =>
                  setPreviewError(true)
                }
                className="h-full w-full object-contain"
              />
            )}

          </div>

          <div className="flex items-center justify-between gap-3 p-4">

            <div>

              <p className="text-sm font-semibold text-gray-800">
                Image Preview
              </p>

              <p className="mt-1 text-xs text-gray-500">
                {selectedFile
                  ? "Ready to upload"
                  : value.publicId
                    ? "Cloudinary image"
                    : "External image URL"}
              </p>

            </div>

            <button
              type="button"
              disabled={isDisabled}
              onClick={
                selectedFile
                  ? handleRemoveSelection
                  : handleRemoveImage
              }
              aria-label="Remove image"
              className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
            >
              <Trash2 size={16} />

              Remove
            </button>

          </div>

        </div>
      )}

      {/* Upload button */}
      {mode === "file" && selectedFile && (
        <div className="space-y-2">

          <button
            type="button"
            disabled={isDisabled}
            onClick={handleUpload}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? (
              <>
                <Loader2
                  size={20}
                  className="animate-spin"
                />

                Uploading Image...
              </>
            ) : (
              <>
                <CloudUpload size={20} />

                Upload Image
              </>
            )}
          </button>

          {uploading && (
            <button
              type="button"
              onClick={handleCancelUpload}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              <X size={16} />

              Cancel Upload
            </button>
          )}

        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
          />

          <span>{error}</span>
        </div>
      )}

      {/* Success message */}
      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700"
        >
          <CheckCircle2
            size={18}
            className="mt-0.5 shrink-0"
          />

          <span>{success}</span>
        </div>
      )}

    </div>
  );
}

