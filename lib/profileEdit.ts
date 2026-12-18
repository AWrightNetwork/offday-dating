// Me → Edit profile: exactly the fields a member may change, shared by the website and the app. Birth date, status
// and verification are never sent (the database refuses them: the app once sent its loaded `verification` back and
// every save failed with "Could not save.").
export type ProfileEdit = {
  first_name: string; role_category_id: number | null; role_title: string | null; home_city_id: number | null;
  bio: string | null; mode: string;
};
export function profileEditPatch(v: {
  first_name: string; role_category_id: number | null; role_title?: string | null; home_city_id: number | null;
  bio?: string | null; mode: string;
}): ProfileEdit {
  return {
    first_name: v.first_name.trim(),
    role_category_id: v.role_category_id,
    role_title: v.role_title?.trim() || null,
    home_city_id: v.home_city_id,
    bio: v.bio?.trim() || null,
    mode: v.mode,
  };
}
