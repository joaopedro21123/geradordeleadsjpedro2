export interface Estado {
  id: number;
  sigla: string;
  nome: string;
}

export interface Cidade {
  id: number;
  nome: string;
}

export const fetchEstados = async (): Promise<Estado[]> => {
  try {
    const response = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados');
    const data = await response.json();
    return data.sort((a: Estado, b: Estado) => a.nome.localeCompare(b.nome));
  } catch (error) {
    console.error('Erro ao buscar estados:', error);
    return [];
  }
};

export const fetchCidades = async (uf: string): Promise<Cidade[]> => {
  try {
    const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`);
    const data = await response.json();
    return data.sort((a: Cidade, b: Cidade) => a.nome.localeCompare(b.nome));
  } catch (error) {
    console.error('Erro ao buscar cidades:', error);
    return [];
  }
};

export const fetchCidadesVizinhas = async (cidadeId: number): Promise<Cidade[]> => {
  try {
    // 1. Descobrir a microrregião da cidade
    const cityResponse = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${cidadeId}`);
    const cityData = await cityResponse.json();
    const microRegiaoId = cityData.microrregiao.id;

    // 2. Buscar todos os municípios dessa microrregião
    const microResponse = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/microrregioes/${microRegiaoId}/municipios`);
    const microData = await microResponse.json();
    
    return microData;
  } catch (error) {
    console.error('Erro ao buscar cidades vizinhas:', error);
    return [];
  }
};
