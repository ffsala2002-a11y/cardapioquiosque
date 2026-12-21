import { supabase } from "./supabase";

const MAX_LADO = 1000; // redimensiona no navegador para economizar espaço no GitHub

async function comprimir(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, "image/webp", 0.82));
}

const paraBase64 = (blob) =>
  new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1]);
    r.onerror = fail;
    r.readAsDataURL(blob);
  });

// Envia para a Edge Function, que grava no GitHub e devolve a URL pública.
export async function uploadImage(file) {
  const blob = await comprimir(file);
  const contentBase64 = await paraBase64(blob);
  const { data, error } = await supabase.functions.invoke("upload-image", {
    body: { filename: file.name, contentType: "image/webp", contentBase64 },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data.url;
}
