/** Changes with every new photo, so browsers can keep it. */
export const photoUrl = (userId: string, photoId: string | null | undefined) => (photoId ? `/members/${userId}/photo/${photoId}` : undefined);
