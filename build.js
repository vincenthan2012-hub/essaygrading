import { copyFile, mkdir } from 'node:fs/promises';

const dist = new URL('./dist/',import.meta.url);
await mkdir(dist,{recursive:true});
const files = ['index.html','app.js','cloud.js','style.css','feedback-pdf.js','rubrics.js','providers.js'];
await Promise.all(files.map(file => copyFile(new URL(file,import.meta.url),new URL(file,dist))));
await copyFile(new URL('./node_modules/@supabase/supabase-js/dist/umd/supabase.js',import.meta.url),
  new URL('supabase-sdk.js',dist));
