const width = 595, height = 842, margin = 44;
const inner = width - 2*margin;
const green = '#195743', ink = '#203932', muted = '#526762';
const family = '"PingFang SC","Microsoft YaHei",sans-serif';

export function createFeedbackPdf(report, name) {
  const {context:c} = report;
  const pages = [];
  let canvas, ctx, y;

  function write(text,x,baseline,size,color=ink,bold=false) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px ' + family;
    ctx.fillStyle = color;
    ctx.fillText(text,x,baseline);
  }

  function page() {
    canvas = document.createElement('canvas');
    canvas.width = width*2;
    canvas.height = height*2;
    pages.push(canvas);
    ctx = canvas.getContext('2d');
    ctx.scale(2,2);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle = green;
    ctx.fillRect(margin,43,32,4);
    write('阅卷室  /  英语作文批改报告',margin,65,11,green,true);
    ctx.fillStyle = '#dae3dc';
    ctx.fillRect(margin,793,inner,1);
    write('AI 评分供学习参考',margin,814,10,muted);
    write(String(pages.length),width-margin-14,814,10,muted);
    y = 96;
  }

  function reserve(space) {
    if (y + space > 779) page();
  }

  function lines(text,size,max=inner) {
    ctx.font = size + 'px ' + family;
    const output = [];
    for (const paragraph of String(text).split('\n')) {
      let line = '';
      for (const word of paragraph.match(/[!-~]+|./gu) || []) {
        for (const token of ctx.measureText(word).width > max ? [...word] : [word]) {
          if (line && ctx.measureText(line + token).width > max) {
            output.push(line.trimEnd());
            line = '';
          }
          line += line || token.trim() ? token : '';
        }
      }
      output.push(line.trimEnd());
    }
    return output;
  }

  function paragraph(text,{size=12,color=ink,indent=0}={}) {
    const leading = size+7;
    for (const line of lines(text,size,inner-indent-8)) {
      reserve(leading);
      write(line,margin+indent,y+size,size,color);
      y += leading;
    }
    y += 6;
  }

  function heading(text) {
    reserve(62);
    y += 10;
    ctx.fillStyle = '#eaf2e9';
    ctx.fillRect(margin,y,inner,25);
    write(text,margin+10,y+17,12,green,true);
    y += 33;
  }

  page();
  write('英语写作反馈',margin,y+28,28,ink,true);
  y += 47;
  paragraph([name,c.exam,c.task,report.sample ? '示例' : ''].filter(Boolean).join('  ·  '),{color:muted});
  ctx.fillStyle = green;
  ctx.fillRect(margin,y,inner,57);
  write('总分',margin+14,y+33,12,'#e1f1e4',true);
  write(report.score + ' / ' + c.max,margin+64,y+37,26,'#fff',true);
  y += 68;
  paragraph(report.summary);

  heading('审题与任务完成');
  paragraph(report.taskResponse);
  heading('分项评分');
  report.dimensions.forEach((dimension,index) => {
    reserve(46);
    paragraph(c.dims[index] + (c.each ? '   ' + dimension.score + ' / ' + c.each : ''),{color:green});
    paragraph(dimension.comment,{indent:12});
  });

  heading('逐句批注');
  if (!report.issues.length) paragraph('没有可精确匹配原文的逐句批注。',{color:muted});
  report.issues.forEach((issue,index) => {
    reserve(94);
    paragraph((index+1) + '. ' + issue.type,{color:green});
    paragraph('原句　' + issue.quote,{indent:12,color:muted});
    paragraph('改法　' + issue.revision,{indent:12,color:green});
    paragraph(issue.explanation,{indent:12});
    y += 5;
  });

  heading('优先改进');
  report.nextSteps.forEach((step,index) => paragraph((index+1) + '. ' + step));
  return encodePdf(pages);
}

// Embed the rendered pages so the exported PDF retains the system's Chinese glyphs.
function encodePdf(pages) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    length += bytes.length;
  }
  function object(id,body,stream) {
    offsets[id] = length;
    append(id + ' 0 obj\n' + body);
    if (stream) {
      append('\nstream\n');
      append(stream);
      append('\nendstream');
    }
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count ' + pages.length + ' /Kids [' +
    pages.map((_,index) => (3+index*3) + ' 0 R').join(' ') + '] >>');
  pages.forEach((page,index) => {
    const id = 3+index*3;
    const pixels = Uint8Array.from(atob(page.toDataURL('image/jpeg',.94).split(',')[1]),ch=>ch.charCodeAt(0));
    const paint = encoder.encode('q 595 0 0 842 0 0 cm /PageImage Do Q');
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ' +
      (id+1) + ' 0 R >> >> /Contents ' + (id+2) + ' 0 R >>');
    object(id+1,'<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode' +
      ' /Width ' + page.width + ' /Height ' + page.height + ' /Length ' + pixels.length + ' >>',pixels);
    object(id+2,'<< /Length ' + paint.length + ' >>',paint);
  });
  const xref = length;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10,'0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
}
