export interface Publication {
  sequence: number;
  model_id: string;
  action: "register:published" | "publish" | "archive" | "default";
  at: string;
}
