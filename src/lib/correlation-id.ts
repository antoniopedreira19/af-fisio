const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem O/0/I/1 para evitar confusao
const COMPRIMENTO = 7; // produz "ABC-DEFG"

export function gerarRequestId(): string {
  let chars = "";
  for (let i = 0; i < COMPRIMENTO; i += 1) {
    chars += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
  }
  return `${chars.slice(0, 3)}-${chars.slice(3)}`;
}
