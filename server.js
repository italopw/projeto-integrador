const http = require('http');
const url = require('url');

// ============================================================================
// BANCO DE DADOS EM MEMÓRIA (Inicializado com dados de exemplo para testes)
// ============================================================================
let fornecedores = [
  {
    id: 1,
    nome: 'Fornecedor Padrão LTDA',
    cnpj: '11.111.111/0001-11',
    endereco: 'Av. Central, 1000 - Centro',
    telefone: '(11) 3333-4444',
    email: 'contato@padrao.com',
    contato: 'João Silva'
  }
];

let produtos = [
  {
    id: 1,
    nome: 'Notebook Corporativo 15',
    codigoBarras: '123456789',
    descricao: 'Notebook para uso empresarial com 16GB RAM e SSD 512GB.',
    quantidade: 25,
    categoria: 'Eletrônicos',
    validade: null,
    fornecedoresIds: [1]
  }
];

let nextFornecedorId = 2;
let nextProdutoId = 2;

// ============================================================================
// FUNÇÕES AUXILIARES (Resposta JSON e Leitura do Body)
// ============================================================================
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data, null, 2));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('JSON inválido no corpo da requisição.'));
      }
    });
    req.on('error', reject);
  });
}

// ============================================================================
// SERVIDOR HTTP E ROTAS REST (Produtos, Fornecedores e Associações)
// ============================================================================
const server = http.createServer(async (req, res) => {
  // Trata requisições preflight de CORS
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const parsedUrl = url.parse(req.url, true);
  const path = parsedUrl.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;

  try {
    // ------------------------------------------------------------------------
    // ROTA RAIZ (Status da API)
    // ------------------------------------------------------------------------
    if (path === '/' && method === 'GET') {
      return sendJson(res, 200, {
        mensagem: 'API REST - Sistema de Controle de Estoque (Projeto Integrador) está online!',
        rotas: {
          fornecedores: ['GET /fornecedores', 'POST /fornecedores', 'PUT /fornecedores/:id', 'DELETE /fornecedores/:id'],
          produtos: [
            'GET /produtos',
            'GET /produtos/baixo-estoque?limite=10',
            'POST /produtos',
            'PUT /produtos/:id',
            'DELETE /produtos/:id'
          ],
          relatorios: ['GET /relatorios/resumo-estoque'],
          associacoes: [
            'GET /produtos/:id/fornecedores',
            'GET /fornecedores/:id/produtos',
            'POST /associacoes',
            'DELETE /associacoes'
          ]
        }
      });
    }

    // ------------------------------------------------------------------------
    // 1. CONTROLADOR DE FORNECEDORES
    // ------------------------------------------------------------------------
    if (path === '/fornecedores' && method === 'GET') {
      return sendJson(res, 200, fornecedores);
    }

    if (path === '/fornecedores' && method === 'POST') {
      const body = await parseBody(req);
      const { nome, cnpj, endereco, telefone, email, contato } = body;

      if (!nome || !cnpj || !endereco || !telefone || !email || !contato) {
        return sendJson(res, 400, { erro: 'Todos os campos obrigatórios (nome, cnpj, endereco, telefone, email, contato) devem ser preenchidos.' });
      }

      const cnpjExiste = fornecedores.some(f => f.cnpj === cnpj);
      if (cnpjExiste) {
        return sendJson(res, 409, { erro: 'Fornecedor com esse CNPJ já está cadastrado!' });
      }

      const novoFornecedor = {
        id: nextFornecedorId++,
        nome,
        cnpj,
        endereco,
        telefone,
        email,
        contato
      };
      fornecedores.push(novoFornecedor);

      return sendJson(res, 201, {
        mensagem: 'Fornecedor cadastrado com sucesso!',
        fornecedor: novoFornecedor
      });
    }

    const fornMatch = path.match(/^\/fornecedores\/(\d+)$/);
    if (fornMatch) {
      const id = Number(fornMatch[1]);
      const index = fornecedores.findIndex(f => f.id === id);

      if (index === -1) {
        return sendJson(res, 404, { erro: 'Fornecedor não encontrado.' });
      }

      if (method === 'GET') {
        return sendJson(res, 200, fornecedores[index]);
      }

      if (method === 'PUT') {
        const body = await parseBody(req);
        fornecedores[index] = { ...fornecedores[index], ...body, id };
        return sendJson(res, 200, {
          mensagem: 'Fornecedor atualizado com sucesso!',
          fornecedor: fornecedores[index]
        });
      }

      if (method === 'DELETE') {
        fornecedores.splice(index, 1);
        produtos = produtos.map(p => ({
          ...p,
          fornecedoresIds: p.fornecedoresIds.filter(fId => fId !== id)
        }));
        return sendJson(res, 200, { mensagem: 'Fornecedor removido com sucesso!' });
      }
    }

    // ------------------------------------------------------------------------
    // 2. CONTROLADOR DE PRODUTOS
    // ------------------------------------------------------------------------
    if (path === '/produtos' && method === 'GET') {
      return sendJson(res, 200, produtos);
    }

    if (path === '/produtos/baixo-estoque' && method === 'GET') {
      const limiteInformado = parsedUrl.query.limite;
      const limite = limiteInformado === undefined ? 10 : Number(limiteInformado);

      if (
        Array.isArray(limiteInformado) ||
        (limiteInformado !== undefined && String(limiteInformado).trim() === '') ||
        !Number.isSafeInteger(limite) ||
        limite < 0
      ) {
        return sendJson(res, 400, { erro: 'O parâmetro limite deve ser um inteiro não negativo.' });
      }

      const produtosBaixoEstoque = produtos.filter(produto => Number(produto.quantidade) <= limite);
      return sendJson(res, 200, {
        limite,
        total: produtosBaixoEstoque.length,
        produtos: produtosBaixoEstoque
      });
    }

    if (path === '/produtos' && method === 'POST') {
      const body = await parseBody(req);
      const { nome, codigoBarras, descricao, quantidade, categoria, validade } = body;

      if (!nome || !descricao || !categoria) {
        return sendJson(res, 400, { erro: 'Os campos obrigatórios (nome, descricao, categoria) devem ser preenchidos.' });
      }

      if (codigoBarras && produtos.some(p => p.codigoBarras === String(codigoBarras))) {
        return sendJson(res, 409, { erro: 'Produto com este código de barras já está cadastrado!' });
      }

      const novoProduto = {
        id: nextProdutoId++,
        nome,
        codigoBarras: codigoBarras ? String(codigoBarras) : '',
        descricao,
        quantidade: quantidade !== undefined ? Number(quantidade) : 0,
        categoria,
        validade: validade || null,
        fornecedoresIds: []
      };
      produtos.push(novoProduto);

      return sendJson(res, 201, {
        mensagem: 'Produto cadastrado com sucesso!',
        produto: novoProduto
      });
    }

    const prodMatch = path.match(/^\/produtos\/(\d+)$/);
    if (prodMatch) {
      const id = Number(prodMatch[1]);
      const index = produtos.findIndex(p => p.id === id);

      if (index === -1) {
        return sendJson(res, 404, { erro: 'Produto não encontrado.' });
      }

      if (method === 'GET') {
        return sendJson(res, 200, produtos[index]);
      }

      if (method === 'PUT') {
        const body = await parseBody(req);
        produtos[index] = { ...produtos[index], ...body, id };
        return sendJson(res, 200, {
          mensagem: 'Produto atualizado com sucesso!',
          produto: produtos[index]
        });
      }

      if (method === 'DELETE') {
        produtos.splice(index, 1);
        return sendJson(res, 200, { mensagem: 'Produto removido com sucesso!' });
      }
    }

    if (path === '/relatorios/resumo-estoque' && method === 'GET') {
      const unidadesEmEstoque = produtos.reduce((total, produto) => {
        const quantidade = Number(produto.quantidade);
        return total + (Number.isFinite(quantidade) ? quantidade : 0);
      }, 0);

      const produtosPorCategoria = produtos.reduce((categorias, produto) => {
        const categoria = produto.categoria || 'Sem categoria';
        categorias[categoria] = (categorias[categoria] || 0) + 1;
        return categorias;
      }, Object.create(null));

      return sendJson(res, 200, {
        produtosCadastrados: produtos.length,
        fornecedoresCadastrados: fornecedores.length,
        unidadesEmEstoque,
        produtosPorCategoria
      });
    }

    // ------------------------------------------------------------------------
    // 3. CONTROLADOR DE ASSOCIAÇÃO PRODUTO / FORNECEDOR
    // ------------------------------------------------------------------------
    const prodFornMatch = path.match(/^\/produtos\/(\d+)\/fornecedores$/);
    if (prodFornMatch && method === 'GET') {
      const prodId = Number(prodFornMatch[1]);
      const produto = produtos.find(p => p.id === prodId);
      if (!produto) return sendJson(res, 404, { erro: 'Produto não encontrado.' });

      const associados = fornecedores.filter(f => produto.fornecedoresIds.includes(f.id));
      return sendJson(res, 200, { produto: produto.nome, fornecedores: associados });
    }

    const fornProdMatch = path.match(/^\/fornecedores\/(\d+)\/produtos$/);
    if (fornProdMatch && method === 'GET') {
      const fornId = Number(fornProdMatch[1]);
      const fornecedor = fornecedores.find(f => f.id === fornId);
      if (!fornecedor) return sendJson(res, 404, { erro: 'Fornecedor não encontrado.' });

      const fornecidos = produtos.filter(p => p.fornecedoresIds.includes(fornId));
      return sendJson(res, 200, { fornecedor: fornecedor.nome, produtos: fornecidos });
    }

    if (path === '/associacoes' && method === 'POST') {
      const body = await parseBody(req);
      const produtoId = Number(body.produtoId);
      const fornecedorId = Number(body.fornecedorId);

      const produto = produtos.find(p => p.id === produtoId);
      const fornecedor = fornecedores.find(f => f.id === fornecedorId);

      if (!produto || !fornecedor) {
        return sendJson(res, 404, { erro: 'Produto ou Fornecedor não encontrado.' });
      }

      if (produto.fornecedoresIds.includes(fornecedorId)) {
        return sendJson(res, 409, { erro: 'Fornecedor já está associado a este produto!' });
      }

      produto.fornecedoresIds.push(fornecedorId);
      return sendJson(res, 201, {
        mensagem: 'Fornecedor associado com sucesso ao produto!',
        produtoId,
        fornecedorId
      });
    }

    if (path === '/associacoes' && method === 'DELETE') {
      const body = await parseBody(req);
      const produtoId = Number(body.produtoId || parsedUrl.query.produtoId);
      const fornecedorId = Number(body.fornecedorId || parsedUrl.query.fornecedorId);

      const produto = produtos.find(p => p.id === produtoId);
      if (!produto) {
        return sendJson(res, 404, { erro: 'Produto não encontrado.' });
      }

      produto.fornecedoresIds = produto.fornecedoresIds.filter(id => id !== fornecedorId);
      return sendJson(res, 200, {
        mensagem: 'Fornecedor desassociado com sucesso!',
        produtoId,
        fornecedorId
      });
    }

    // Rota não encontrada
    return sendJson(res, 404, { erro: 'Rota não encontrada.' });
  } catch (err) {
    return sendJson(res, 400, { erro: err.message || 'Erro ao processar requisição.' });
  }
});

// Usa a porta do provedor de nuvem (Replit, Render, etc.) ou 3000 localmente
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`API REST rodando na porta ${PORT}`);
});