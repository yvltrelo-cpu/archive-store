export type Category = { id: string; name: string; sort_order: number };
export type Product = {
  id: string; name: string; price: number; category_id: string | null;
  description: string | null; brand: string | null; tags: string[]; url: string;
  open_new_tab: boolean; featured: boolean; image_url: string; image_path: string | null; created_at: string;
};
export type Settings = {
  site_name: string; logo_text: string; logo_image_url: string | null; background_image_url: string | null;
  background_color: string; text_color: string; currency: string; grid_gap: number; columns: number;
  announcement: string; featured_first: boolean; open_new_tab: boolean;
};
export type SiteData = { settings: Settings; categories: Category[]; products: Product[] };

export const DEFAULT_SETTINGS: Settings = {
  site_name: "ARCHIVE", logo_text: "Archive", logo_image_url: null, background_image_url: "/background.svg",
  background_color: "#ffffff", text_color: "#111111", currency: "USD", grid_gap: 28, columns: 5,
  announcement: "", featured_first: true, open_new_tab: false,
};
