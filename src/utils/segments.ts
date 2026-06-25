export const SegmentosCNAEs: Record<string, string[]> = {
  'restaurante': [
    '5611-2/01', // Restaurantes e similares
    '5611-2/03', // Lanchonetes, casas de chá, de sucos e similares
    '5611-2/04', // Bares e outros estabelecimentos especializados em servir bebidas, sem entretenimento
    '5611-2/05', // Bares e outros estabelecimentos especializados em servir bebidas, com entretenimento
    '5620-1/04'  // Fornecimento de alimentos preparados preponderantemente para consumo domiciliar
  ],
  'vestuario': [
    '4781-4/00', // Comércio varejista de artigos do vestuário e acessórios
    '4782-2/01', // Comércio varejista de calçados
    '4782-2/02'  // Comércio varejista de artigos de viagem
  ],
  'clinica_medica': [
    '8630-5/01', // Atividade médica ambulatorial com recursos para realização de procedimentos cirúrgicos
    '8630-5/02', // Atividade médica ambulatorial com recursos para realização de exames complementares
    '8630-5/03'  // Atividade médica ambulatorial restrita a consultas
  ],
  'beleza_estetica': [
    '9602-5/01', // Cabeleireiros, manicure e pedicure
    '9602-5/02'  // Atividades de estética e outros serviços de cuidados com a beleza
  ],
  'supermercados': [
    '4711-3/01', // Comércio varejista de mercadorias em geral, com predominância de produtos alimentícios - hipermercados
    '4711-3/02', // Comércio varejista de mercadorias em geral, com predominância de produtos alimentícios - supermercados
    '4712-1/00'  // Comércio varejista de mercadorias em geral, com predominância de produtos alimentícios - minimercados, mercearias e armazéns
  ],
  'materiais_construcao': [
    '4744-0/99', // Comércio varejista de materiais de construção em geral
    '4744-0/01', // Comércio varejista de ferragens e ferramentas
    '4744-0/05'  // Comércio varejista de materiais de construção não especificados anteriormente
  ]
};

export const SegmentosOpcoes = [
  { value: '', label: 'Todos os segmentos' },
  { value: 'restaurante', label: 'Restaurantes e Alimentação' },
  { value: 'vestuario', label: 'Lojas de Vestuário e Calçados' },
  { value: 'clinica_medica', label: 'Clínicas Médicas' },
  { value: 'beleza_estetica', label: 'Salões de Beleza e Estética' },
  { value: 'supermercados', label: 'Supermercados e Mercearias' },
  { value: 'materiais_construcao', label: 'Materiais de Construção' }
];
