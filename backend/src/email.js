// Envio de e-mail do protótipo: o conteúdo é exibido no terminal do servidor.
// Em produção, esta função seria trocada por um envio real (ex.: SMTP), sem mudar as rotas.
export function enviarEmail(para, assunto, texto) {
  console.log(`\n[e-mail] Para: ${para}\n[e-mail] Assunto: ${assunto}\n[e-mail] ${texto}\n`);
}
