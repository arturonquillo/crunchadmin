export const MOCK_LOCATIONS = [
  {
    locationName: "accounts/mock-acct/locations/mock-loc-1",
    title: "Le Crunch — Ponta Verde",
    address: "Av. da Paz, Maceió — AL",
    placeId: "ChIJmockLeCrunchPV",
    isSelected: true,
  },
  {
    locationName: "accounts/mock-acct/locations/mock-loc-2",
    title: "Le Crunch — Delivery Hub",
    address: "Maceió — AL",
    placeId: "ChIJmockLeCrunchDH",
    isSelected: false,
  },
];

export type MockReviewSeed = {
  reviewName: string;
  reviewerName: string;
  starRating: number;
  comment: string;
  daysAgo: number;
  replyComment?: string;
};

export const MOCK_REVIEWS: MockReviewSeed[] = [
  {
    reviewName: "accounts/mock-acct/locations/mock-loc-1/reviews/r1",
    reviewerName: "Camila R.",
    starRating: 5,
    comment:
      "Comida incrível e atendimento super atencioso. O smash burger estava perfeito!",
    daysAgo: 1,
  },
  {
    reviewName: "accounts/mock-acct/locations/mock-loc-1/reviews/r2",
    reviewerName: "Pedro Almeida",
    starRating: 4,
    comment:
      "Gostei bastante. Só demorou um pouco na entrega, mas o sabor compensou.",
    daysAgo: 2,
  },
  {
    reviewName: "accounts/mock-acct/locations/mock-loc-1/reviews/r3",
    reviewerName: "Juliana M.",
    starRating: 2,
    comment:
      "O pedido veio frio e faltou molho. Esperava mais pelo valor.",
    daysAgo: 3,
  },
  {
    reviewName: "accounts/mock-acct/locations/mock-loc-1/reviews/r4",
    reviewerName: "Rafael S.",
    starRating: 5,
    comment: "Melhor custo-benefício da região. Voltarei com certeza!",
    daysAgo: 5,
    replyComment:
      "Rafael, obrigado pelo carinho! Foi um prazer te receber — te esperamos de novo em breve.",
  },
  {
    reviewName: "accounts/mock-acct/locations/mock-loc-1/reviews/r5",
    reviewerName: "Ana Beatriz",
    starRating: 3,
    comment: "Ambiente bom, mas a fila estava grande no sábado à noite.",
    daysAgo: 6,
  },
];

export function mockConnectionIds() {
  return {
    googleUserId: "mock-google-user",
    googleEmail: "owner@mock.lecrunch.com.br",
    googleName: "Arturo (mock)",
    accessToken: "mock-access-token",
    refreshToken: "mock-refresh-token",
  };
}

export const MOCK_DRAFT_BANK: Record<number, string[]> = {
  5: [
    "Que alegria ler isso! Obrigado pelo carinho — foi um prazer te receber. Te esperamos de novo em breve!",
    "Muito obrigado! Ficamos felizes que tenha curtido. Conta com a gente na próxima visita.",
    "Obrigado de coração! Comentários assim animam toda a equipe. Até logo!",
  ],
  4: [
    "Obrigado pelo feedback! Que bom que gostou — vamos cuidar ainda mais do tempo de espera. Te vemos em breve!",
    "Agradecemos a nota e o comentário. Estamos sempre ajustando o fluxo para melhorar. Volte quando quiser!",
    "Valeu demais! Seu detalhe nos ajuda a evoluir. Será um prazer te receber de novo.",
  ],
  3: [
    "Obrigado por compartilhar. Lamentamos a fila — estamos reforçando o atendimento nos horários de pico. Esperamos te surpreender na próxima!",
    "Apreciamos a honestidade. Vamos trabalhar para deixar a experiência mais fluida. Conte conosco!",
    "Obrigado pelo retorno. Seu comentário nos ajuda a melhorar o ritmo do salão. Esperamos uma nova chance em breve.",
  ],
  2: [
    "Puxa, sentimos muito pela experiência. Queremos corrigir isso — se puder nos escrever, vamos cuidar do seu próximo pedido com carinho.",
    "Obrigado por avisar. Não é o padrão que buscamos. Por favor, fale conosco para repararmos da melhor forma.",
    "Lamentamos de verdade. Sua opinião é importante — estamos revisando o processo para que isso não se repita.",
  ],
  1: [
    "Sentimos muito. Queremos entender o que aconteceu e fazer a correção. Por favor, entre em contato conosco para cuidarmos disso.",
    "Pedimos desculpas pela experiência. Não é o que desejamos oferecer — vamos investigar e melhorar com urgência.",
    "Obrigado por nos alertar, mesmo com a frustração. Conte conosco para resolver e te receber melhor da próxima vez.",
  ],
};
