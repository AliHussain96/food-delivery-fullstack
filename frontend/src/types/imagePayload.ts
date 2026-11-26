// Image fields returned by the backend
export interface ManagedImageFields {
  image: string;
  imageId?: string;
  imagePublicId?: string;
}

// Image fields accepted during creation
export type CreateImagePayload =
  | {
      image: string;
      imageId?: null;
    }
  | {
      image?: string;
      imageId: string;
    };

// Image fields accepted during updates
export interface UpdateImagePayload {
  image?: string;
  imageId?: string | null;
}
