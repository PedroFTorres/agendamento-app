(() => {
  let pedidosDataAtual = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let pedidosFiltroStatus = "todos";
  let pedidosFiltroCliente = "";
  let pedidosFiltroRepresentante = "";
  let unsubscribePedidos = null;

  function atualizarCabecalhoDashboard(page) {
    const header = document.getElementById("dashboard-header");
    if (!header) return;
    header.classList.toggle("hidden", page !== "dashboard");
  }

  function formatarMes(data) {
    return data.toLocaleString("pt-BR", {
      month: "long",
      year: "numeric"
    });
  }

  function dataCriacaoPedido(pedido) {
    if (pedido.createdAt?.toDate) return pedido.createdAt.toDate();
    if (pedido.createdAt?.seconds) return new Date(pedido.createdAt.seconds * 1000);
    return null;
  }

  function normalizarNomeRepresentante(valor) {
    return String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function preencherSelectClientesPedidos(nomes) {
    const select = document.getElementById("filtro-cliente-pedidos");
    if (!select) return;

    const valorAtual = pedidosFiltroCliente;
    select.innerHTML = `<option value="">Todos os clientes</option>`;

    const clientesUnicos = new Map();
    Array.from(nomes).filter(Boolean).forEach(nome => {
      const chave = normalizarNomeRepresentante(nome);
      if (chave && !clientesUnicos.has(chave)) clientesUnicos.set(chave, String(nome).trim());
    });

    Array.from(clientesUnicos.entries())
      .sort(([, nomeA], [, nomeB]) => nomeA.localeCompare(nomeB, "pt-BR"))
      .forEach(([chave, nome]) => {
        const option = document.createElement("option");
        option.value = chave;
        option.textContent = nome;
        select.appendChild(option);
      });

    if (valorAtual && clientesUnicos.has(valorAtual)) {
      select.value = valorAtual;
    } else if (valorAtual) {
      pedidosFiltroCliente = "";
      select.value = "";
    }
  }

  function preencherSelectProduto(select, listaProdutos) {
    if (!select) return;
    const valorAtual = select.value;
    select.innerHTML = `<option value="">Selecione produto</option>`;
    listaProdutos.forEach(nome => {
      const opt = document.createElement("option");
      opt.value = nome;
      opt.textContent = nome;
      select.appendChild(opt);
    });
    if (valorAtual) select.value = valorAtual;
  }

  function formatarInputQuantidadePedido(input) {
    input?.addEventListener("input", (e) => {
      let v = e.target.value.replace(/\D/g, "");
      if (!v) {
        e.target.value = "";
        return;
      }
      e.target.value = Number(v).toLocaleString("pt-BR");
    });
  }

  function lerPrecoNegociadoPedido(valor) {
    const texto = String(valor || "").trim();
    if (!texto) return null;
    const normalizado = texto.includes(",")
      ? texto.replace(/\./g, "").replace(",", ".")
      : texto;
    const preco = Number(normalizado);
    return Number.isFinite(preco) && preco > 0 ? preco : null;
  }

  function horarioCarregamentoPermitido(valor) {
    const horario = String(valor || "").trim();
    return /^\d{2}:\d{2}$/.test(horario) && horario >= "07:00" && horario <= "14:30";
  }

  function gerarOpcoesHorarioCarregamento() {
    const opcoes = ['<option value="">Selecione o horário</option>'];
    for (let minutos = 7 * 60; minutos <= (14 * 60) + 30; minutos += 5) {
      const hora = String(Math.floor(minutos / 60)).padStart(2, "0");
      const minuto = String(minutos % 60).padStart(2, "0");
      const horario = `${hora}:${minuto}`;
      opcoes.push(`<option value="${horario}">${horario}</option>`);
    }
    return opcoes.join("");
  }

  function atualizarBotoesRemoverProduto() {
    const linhas = document.querySelectorAll("#p-itens .pedido-item");
    linhas.forEach((linha) => {
      linha
        .querySelector(".btn-remover-produto")
        ?.classList.toggle("hidden", linhas.length === 1);
    });
  }

  function montarPedidoCard(p) {
    const corStatus =
      p.status === "pendente" ? "orange" :
      p.status === "aprovado" ? "green" :
      "red";

    const item = document.createElement("div");
    item.className = "pedido-card bg-white p-3 rounded shadow cursor-pointer";
    item.dataset.cliente = normalizarNomeRepresentante(p.clienteNome);
    item.dataset.representante = normalizarNomeRepresentante(p.representanteNome);
    item.dataset.status = String(p.status || "").toLowerCase();
    item.innerHTML = `
      <div style="font-size:12px; color:#666;">
        Pedido: <b>${p.codigo || "-"}</b>
      </div>

      <b>${p.clienteNome || "-"}</b> - ${
        typeof formatarItensPedidoTexto === "function"
          ? formatarItensPedidoTexto(p)
          : `${p.produtoNome || "-"} (${formatQuantidade(p.quantidade)})`
      }<br>

      <div style="font-size:12px; color:#555;">
        Representante: ${p.representanteNome || "nao informado"}
      </div>

      <span style="color:${corStatus}; font-weight:bold">
        ${p.status || "-"}
      </span>

      ${PERFIL === "admin" ? `
        <div class="mt-2 space-x-2">
          ${p.status === "aprovado" ? `
            <button data-id="${p.id}" class="btn-excluir bg-red-800 text-white px-2 py-1 rounded">
              Excluir
            </button>
          ` : ""}

          ${p.status === "pendente" ? `
            <button data-id="${p.id}" class="btn-aprovar bg-green-600 text-white px-2 py-1 rounded">
              Aprovar
            </button>
          ` : ""}

          ${["pendente", "aprovado"].includes(p.status) ? `
            <button data-id="${p.id}" class="btn-cancelar bg-red-600 text-white px-2 py-1 rounded">
              Cancelar
            </button>
          ` : ""}

          <button data-id="${p.id}" class="btn-editar bg-blue-600 text-white px-2 py-1 rounded">
            Editar
          </button>
        </div>
      ` : ""}
    `;

    item.addEventListener("click", () => {
      if (typeof window.abrirModalDetalhesPedido === "function") {
        window.abrirModalDetalhesPedido(p);
        return;
      }

      const prazoFallback = p.prazoPagamento || p.data || "-";
      alert(
        `Pedido: ${p.codigo || "-"}\n` +
        `Cliente: ${p.clienteNome || "-"}\n` +
        `Produtos: ${
          typeof formatarItensPedidoTexto === "function"
            ? formatarItensPedidoTexto(p)
            : (p.produtoNome || "-")
        }\n` +
        `Quantidade total: ${formatQuantidade(p.quantidade || 0)}\n` +
        `Prazo: ${prazoFallback}\n` +
        `Observacao: ${p.observacao || "-"}`
      );
    });

    item.querySelector(".btn-excluir")?.addEventListener("click", (e) => {
      e.stopPropagation();
      excluirPedidoCompleto(p.id);
    });
    item.querySelector(".btn-editar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      editarPedidoAprovado(p.id);
    });
    item.querySelector(".btn-aprovar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      aprovarPedido(p.id, e.target);
    });
    item.querySelector(".btn-cancelar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      cancelarPedido(p.id, e.target);
    });

    return item;
  }

  async function carregarSelectRepresentantes() {
    const select = document.getElementById("filtro-representante-pedidos");
    if (PERFIL !== "admin" || !select) return;

    try {
      const snap = await db.collection("usuarios")
        .where("perfil", "==", "representante")
        .get();
      const nomes = new Set();

      snap.forEach(doc => {
        const nome = String(doc.data()?.nome || "").trim();
        if (nome) nomes.add(nome);
      });

      Array.from(nomes)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .forEach(nome => {
          const option = document.createElement("option");
          option.value = nome;
          option.textContent = nome;
          select.appendChild(option);
        });

      select.value = pedidosFiltroRepresentante;
    } catch (e) {
      console.error("Erro ao carregar representantes do filtro:", e);
    }
  }

  async function configurarNovoPedido(user, listaProdutos) {
    const clienteSelect = document.getElementById("p-cliente");
    const produtoSelect = document.getElementById("p-produto");
    if (!clienteSelect || !produtoSelect) return;

    let cliQuery = db.collection("clientes");
    if (PERFIL === "representante") {
      cliQuery = cliQuery.where("userId", "==", user.uid);
    }

    const cliSnap = await cliQuery.orderBy("nome").get();
    const clientesNovoPedido = [];
    cliSnap.forEach(doc => {
      const dados = doc.data() || {};
      const nome = String(dados.nome || "").trim();
      if (!nome) return;
      clientesNovoPedido.push({
        id: doc.id,
        nome,
        bloqueado: dados.bloqueado === true,
        motivoBloqueio: dados.motivoBloqueio || ""
      });
    });

    const letraCliente = document.getElementById("p-cliente-letra");
    const normalizarInicialCliente = (valor) => String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .trim();

    function preencherClientesNovoPedido(letra = "") {
      const inicial = normalizarInicialCliente(letra);
      const clienteSelecionado = clienteSelect.value;
      const filtrados = clientesNovoPedido.filter(cliente =>
        !inicial || normalizarInicialCliente(cliente.nome).startsWith(inicial)
      );

      clienteSelect.innerHTML = `<option value="">Selecione cliente</option>`;
      filtrados.forEach(cliente => {
        const opt = document.createElement("option");
        opt.value = cliente.nome;
        opt.textContent = cliente.bloqueado && PERFIL === "representante"
          ? `${cliente.nome} — BLOQUEADO`
          : cliente.nome;
        opt.dataset.id = cliente.id;
        opt.dataset.bloqueado = cliente.bloqueado ? "true" : "false";
        opt.dataset.motivoBloqueio = cliente.motivoBloqueio;
        if (cliente.bloqueado && PERFIL === "representante") opt.disabled = true;
        clienteSelect.appendChild(opt);
      });

      if (filtrados.some(cliente => cliente.nome === clienteSelecionado)) {
        clienteSelect.value = clienteSelecionado;
      }
    }

    preencherClientesNovoPedido();
    letraCliente?.addEventListener("change", () => {
      preencherClientesNovoPedido(letraCliente.value);
      clienteSelect.focus();
    });

    preencherSelectProduto(produtoSelect, listaProdutos);
    formatarInputQuantidadePedido(document.getElementById("p-qtd"));
    document.getElementById("p-responsavel").value = REPRESENTANTE_ATUAL || "";

    function adicionarLinhaProduto() {
      containerItens = document.getElementById("p-itens");
      const primeiraLinha = containerItens?.querySelector(".pedido-item");
      if (!containerItens || !primeiraLinha) return;

      const novaLinha = primeiraLinha.cloneNode(true);
      novaLinha.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      preencherSelectProduto(novaLinha.querySelector(".pedido-produto"), listaProdutos);
      const inputQuantidade = novaLinha.querySelector(".pedido-qtd");
      const inputPrecoNegociado = novaLinha.querySelector(".pedido-preco-negociado");
      if (inputQuantidade) inputQuantidade.value = "";
      if (inputPrecoNegociado) inputPrecoNegociado.value = "";
      formatarInputQuantidadePedido(inputQuantidade);
      novaLinha.querySelector(".btn-remover-produto")?.addEventListener("click", () => {
        novaLinha.remove();
        atualizarBotoesRemoverProduto();
      });
      containerItens.appendChild(novaLinha);
      atualizarBotoesRemoverProduto();
    }

    document.querySelector("#p-itens .btn-remover-produto")?.addEventListener("click", (e) => {
      e.currentTarget.closest(".pedido-item")?.remove();
      atualizarBotoesRemoverProduto();
    });
    atualizarBotoesRemoverProduto();
    document.getElementById("btn-adicionar-produto")?.addEventListener("click", adicionarLinhaProduto);

    let pedidoEmEnvio = false;
    document.getElementById("btn-pedido")?.addEventListener("click", async () => {
      if (pedidoEmEnvio) return;

      const btnPedido = document.getElementById("btn-pedido");
      const btnCancelar = document.getElementById("btn-cancelar-modal-pedido");
      const msgEnviando = document.getElementById("msg-enviando-pedido");
      const cliente = clienteSelect.value;
      const clienteDocId = clienteSelect.selectedOptions[0]?.dataset.id || "";
      const itens = Array.from(document.querySelectorAll("#p-itens .pedido-item"))
        .map((linha) => {
          const produtoNome = linha.querySelector(".pedido-produto")?.value || "";
          const valor = (linha.querySelector(".pedido-qtd")?.value || "").replace(/\./g, "");
          const quantidade = parseInt(valor, 10) || 0;
          const precoNegociado = PERFIL === "admin"
            ? lerPrecoNegociadoPedido(linha.querySelector(".pedido-preco-negociado")?.value)
            : null;
          return precoNegociado == null
            ? { produtoNome, quantidade }
            : {
                produtoNome,
                quantidade,
                precoNegociado,
                precoUnitario: precoNegociado,
                valorTotal: precoNegociado * quantidade,
                precoOrigem: "negociado",
                precoManual: true
              };
        })
        .filter((item) => item.produtoNome && item.quantidade > 0);
      const prazo = document.getElementById("p-prazo").value;
      const obs = document.getElementById("p-obs").value;
      const dataCarregamento = document.getElementById("p-data-carregamento")?.value || "";
      const previsaoHorarioChegada = document.getElementById("p-horario-chegada")?.value || "";
      const responsavel = document.getElementById("p-responsavel")?.value.trim() || REPRESENTANTE_ATUAL || "Administrativo";

      if (!prazo) return alert("Selecione o prazo de pagamento.");
      if (!dataCarregamento) return alert("Informe a data do carregamento.");
      if (!previsaoHorarioChegada) return alert("Informe o horário do carregamento.");
      if (!horarioCarregamentoPermitido(previsaoHorarioChegada)) {
        return alert("O horário permitido para carregamento é das 07:00 às 14:30.");
      }
      if (!cliente || !itens.length) return alert("Selecione pelo menos um produto com quantidade.");

      pedidoEmEnvio = true;
      try {
        btnPedido.disabled = true;
        btnPedido.textContent = "Enviando...";
        if (btnCancelar) btnCancelar.disabled = true;
        msgEnviando?.classList.remove("hidden");

        const codigo = await gerarCodigoPedidoUnico();
        let clienteSnapshot = {};
        let representanteUserId = "";

        try {
          let clienteDoc = null;
          if (clienteDocId) {
            const docCliente = await db.collection("clientes").doc(clienteDocId).get();
            if (docCliente.exists) clienteDoc = docCliente.data() || {};
          }

          if (!clienteDoc) {
            let clienteQuery = db.collection("clientes").where("nome", "==", cliente).limit(1);
            if (PERFIL === "representante") {
              clienteQuery = db.collection("clientes")
                .where("userId", "==", user.uid)
                .where("nome", "==", cliente)
                .limit(1);
            }
            const clienteSnap = await clienteQuery.get();
            if (!clienteSnap.empty) clienteDoc = clienteSnap.docs[0].data() || {};
          }

          if (clienteDoc) {
            if (PERFIL === "representante" && clienteDoc.bloqueado === true) {
              const motivo = clienteDoc.motivoBloqueio ? ` Motivo: ${clienteDoc.motivoBloqueio}` : "";
              alert(`Este cliente está bloqueado para novos pedidos.${motivo}`);
              return;
            }

            representanteUserId = clienteDoc.userId || "";
            clienteSnapshot = {
              clienteCnpj: clienteDoc.cnpj || "",
              clienteWhatsapp: clienteDoc.whatsapp || "",
              clienteIe: clienteDoc.ie || "",
              clienteEndereco: clienteDoc.endereco || "",
              clienteNumero: clienteDoc.numero || "",
              clienteBairro: clienteDoc.bairro || "",
              clienteCidade: clienteDoc.cidade || "",
              clienteUf: clienteDoc.uf || ""
            };
          }
        } catch (e) {
          console.warn("Nao foi possivel carregar snapshot do cliente.", e);
        }

        const quantidade = itens.reduce((total, item) => total + item.quantidade, 0);
        await db.collection("pedidos").add({
          codigo,
          userId: user.uid,
          criadoPor: user.uid,
          representanteUserId,
          clienteNome: cliente,
          produtoNome: itens[0]?.produtoNome || "",
          produtosResumo: itens.map((item) => `${item.produtoNome} (${formatQuantidade(item.quantidade)})`).join(", "),
          itens,
          prazoPagamento: prazo,
          data: dataCarregamento,
          dataSolicitada: dataCarregamento,
          previsaoHorarioChegada,
          observacao: obs,
          quantidade,
          representanteNome: responsavel,
          status: "pendente",
          criadoPorAdmin: PERFIL === "admin",
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          ...clienteSnapshot
        });

        try {
          const adminsSnap = await db.collection("usuarios")
            .where("perfil", "==", "admin")
            .get();

          await Promise.all(adminsSnap.docs
            .map(doc => {
              const dados = doc.data() || {};
              return dados.uid || dados.userId || doc.id;
            })
            .filter(Boolean)
            .map(adminUid => db.collection("notificacoes").add({
              userId: adminUid,
              pedidoId: codigo,
              texto: `Novo pedido ${codigo} recebido de ${responsavel}`,
              lida: false,
              createdAt: firebase.firestore.FieldValue.serverTimestamp()
            })));
        } catch (erroNotificacao) {
          console.warn(
            "Pedido salvo, mas não foi possível avisar os administradores agora.",
            erroNotificacao
          );
        }

        alert("A data solicitada poderá sofrer alteração devido à disponibilidade de estoque do material ou ao congestionamento dos carregamentos.");
        document.getElementById("modal-pedido")?.classList.add("hidden");
      } catch (e) {
        console.error(e);
        const limiteFirebase =
          e?.code === "resource-exhausted" ||
          e?.code === "unknown" ||
          String(e?.message || "").includes("429");
        alert(
          limiteFirebase
            ? "O Firebase atingiu um limite temporário. Aguarde alguns minutos e tente novamente."
            : "Erro ao enviar pedido. Tente novamente."
        );
      } finally {
        pedidoEmEnvio = false;
        btnPedido.disabled = false;
        btnPedido.textContent = "Enviar Pedido";
        if (btnCancelar) btnCancelar.disabled = false;
        msgEnviando?.classList.add("hidden");
      }
    });
  }

  window.renderPedidos = function renderPedidosCorrigido() {
    atualizarCabecalhoDashboard("pedidos");

    const pageContent = document.getElementById("page-content");
    pageContent.innerHTML = `
      <h2 class="text-xl font-bold mb-4">Pedidos</h2>

      ${["representante", "admin"].includes(PERFIL) ? `
        <div class="bg-white p-4 rounded shadow mb-4">
          <button id="btn-abrir-modal-pedido" type="button" class="w-full md:w-auto text-white p-2 rounded" style="background-color: #E67E22;">+ Novo Pedido</button>
          <div id="modal-pedido" class="hidden fixed inset-0 bg-black bg-opacity-50 z-50 p-0 md:p-4">
            <div class="bg-white w-full md:max-w-2xl md:mx-auto md:mt-12 rounded-t-2xl md:rounded-xl p-4 md:p-6 max-h-[92vh] overflow-y-auto absolute bottom-0 left-0 right-0 md:static space-y-2">
              <h3 class="text-lg font-bold mb-2">Novo Pedido</h3>
              <label class="block text-sm">
                <span class="block mb-1 font-semibold">Cliente *</span>
                <div class="flex gap-2">
                  <select id="p-cliente-letra" class="border p-2 rounded w-24 flex-none" aria-label="Filtrar clientes pela letra inicial">
                    <option value="">Todos</option>
                    <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option><option value="E">E</option><option value="F">F</option><option value="G">G</option><option value="H">H</option><option value="I">I</option><option value="J">J</option><option value="K">K</option><option value="L">L</option><option value="M">M</option><option value="N">N</option><option value="O">O</option><option value="P">P</option><option value="Q">Q</option><option value="R">R</option><option value="S">S</option><option value="T">T</option><option value="U">U</option><option value="V">V</option><option value="W">W</option><option value="X">X</option><option value="Y">Y</option><option value="Z">Z</option>
                  </select>
                  <select id="p-cliente" class="border p-2 rounded flex-1 min-w-0">
                    <option value="">Selecione cliente</option>
                  </select>
                </div>
              </label>
              <div id="p-itens" class="space-y-2">
                <div class="pedido-item grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <select id="p-produto" class="pedido-produto border p-2 w-full ${PERFIL === "admin" ? "md:col-span-5" : "md:col-span-7"}"></select>
                  <input id="p-qtd" type="text" class="pedido-qtd border p-2 w-full ${PERFIL === "admin" ? "md:col-span-3" : "md:col-span-4"}" placeholder="Quantidade">
                  ${PERFIL === "admin" ? '<input type="text" inputmode="decimal" class="pedido-preco-negociado border p-2 w-full md:col-span-3" placeholder="Preço negociado (opcional)">' : ""}
                  <button type="button" class="btn-remover-produto hidden bg-red-600 text-white p-2 rounded md:col-span-1">x</button>
                </div>
              </div>
              <button id="btn-adicionar-produto" type="button" class="border border-blue-600 text-blue-700 p-2 rounded w-full">+ Adicionar outro produto</button>
              <select id="p-prazo" class="border p-2 w-full" required>
                <option value="" selected disabled>Prazo de pagamento *</option>
                <option value="À vista">À vista</option>
                <option value="10 dias">10 dias</option>
                <option value="15 dias">15 dias</option>
                <option value="20 dias">20 dias</option>
                <option value="30 dias">30 dias</option>
                <option value="45 dias">45 dias</option>
                <option value="30/60 dias">30/60 dias</option>
              </select>
              <input id="p-responsavel" type="text" class="border p-2 w-full" placeholder="Representante/responsavel">
              <label class="block text-sm"><span class="block mb-1 font-semibold">Data do carregamento *</span><input id="p-data-carregamento" type="date" class="border p-2 rounded w-full" required></label>
              <label class="block text-sm"><span class="block mb-1 font-semibold">Horário do carregamento * (07:00 às 14:30)</span><select id="p-horario-chegada" class="border p-2 rounded w-full" required>${gerarOpcoesHorarioCarregamento()}</select></label>
              <input id="p-obs" type="text" class="border p-2 w-full" placeholder="Observacoes (opcional)">
              <p id="msg-enviando-pedido" class="hidden text-center text-sm font-semibold text-blue-700">ENVIANDO SEU PEDIDO...</p>
              <button id="btn-pedido" class="bg-blue-600 text-white p-2 rounded w-full">Enviar Pedido</button>
              <button id="btn-cancelar-modal-pedido" type="button" class="bg-gray-400 text-white p-2 rounded w-full">Cancelar</button>
            </div>
          </div>
        </div>
      ` : ""}

      <div class="flex items-center justify-between mb-3">
        <button id="mes-anterior" class="px-3 py-1 bg-gray-200 rounded">←</button>
        <span id="mes-atual" class="font-bold"></span>
        <button id="mes-proximo" class="px-3 py-1 bg-gray-200 rounded">→</button>
      </div>

      <div class="bg-white p-3 rounded shadow mb-3">
        <div class="grid grid-cols-1 md:grid-cols-${PERFIL === "admin" ? "3" : "2"} gap-3">
          <label class="block">
            <span class="block text-sm font-semibold text-gray-700 mb-1">Status</span>
            <select id="filtro-status-pedidos" class="border p-2 rounded w-full">
              <option value="todos" ${pedidosFiltroStatus === "todos" ? "selected" : ""}>Todos</option>
              <option value="pendente" ${pedidosFiltroStatus === "pendente" ? "selected" : ""}>Pendente</option>
              <option value="aprovado" ${pedidosFiltroStatus === "aprovado" ? "selected" : ""}>Aprovado</option>
              <option value="cancelado" ${pedidosFiltroStatus === "cancelado" ? "selected" : ""}>Cancelado</option>
            </select>
          </label>

          <label class="block">
            <span class="block text-sm font-semibold text-gray-700 mb-1">Cliente</span>
            <select id="filtro-cliente-pedidos" class="border p-2 rounded w-full">
              <option value="">Todos os clientes</option>
            </select>
          </label>

          ${PERFIL === "admin" ? `
            <label class="block">
              <span class="block text-sm font-semibold text-gray-700 mb-1">Representante</span>
              <select id="filtro-representante-pedidos" class="border p-2 rounded w-full">
                <option value="">Todos os representantes</option>
              </select>
            </label>
          ` : ""}
        </div>
      </div>

      <div id="lista-pedidos" class="space-y-2"></div>
    `;

    const lista = document.getElementById("lista-pedidos");
    const mesAtualEl = document.getElementById("mes-atual");

    function aplicarFiltrosCardsPedidos() {
      const cliente = normalizarNomeRepresentante(pedidosFiltroCliente);
      const representante = normalizarNomeRepresentante(pedidosFiltroRepresentante);
      const status = String(pedidosFiltroStatus || "todos").toLowerCase();
      let visiveis = 0;

      lista.querySelectorAll(".pedido-card").forEach(card => {
        const correspondeCliente = !cliente || card.dataset.cliente === cliente;
        const correspondeRepresentante = PERFIL !== "admin"
          || !representante
          || card.dataset.representante === representante;
        const correspondeStatus = status === "todos" || card.dataset.status === status;
        const mostrar = correspondeCliente && correspondeRepresentante && correspondeStatus;
        card.classList.toggle("hidden", !mostrar);
        if (mostrar) visiveis += 1;
      });

      let vazio = document.getElementById("pedidos-filtro-vazio");
      if (!vazio) {
        vazio = document.createElement("p");
        vazio.id = "pedidos-filtro-vazio";
        vazio.className = "text-gray-500";
        vazio.textContent = "Nenhum pedido encontrado para os filtros selecionados.";
        lista.appendChild(vazio);
      }
      vazio.classList.toggle("hidden", visiveis > 0);
    }

    document.getElementById("mes-anterior").onclick = () => {
      pedidosDataAtual = new Date(pedidosDataAtual.getFullYear(), pedidosDataAtual.getMonth() - 1, 1);
      window.renderPedidos();
    };

    document.getElementById("mes-proximo").onclick = () => {
      pedidosDataAtual = new Date(pedidosDataAtual.getFullYear(), pedidosDataAtual.getMonth() + 1, 1);
      window.renderPedidos();
    };

    document.getElementById("filtro-status-pedidos").addEventListener("change", (e) => {
      pedidosFiltroStatus = e.target.value;
      aplicarFiltrosCardsPedidos();
    });

    document.getElementById("filtro-cliente-pedidos")?.addEventListener("change", (e) => {
      pedidosFiltroCliente = e.target.value;
      aplicarFiltrosCardsPedidos();
    });

    document.getElementById("filtro-representante-pedidos")?.addEventListener("change", (e) => {
      pedidosFiltroRepresentante = e.target.value;
      aplicarFiltrosCardsPedidos();
    });

    document.getElementById("btn-abrir-modal-pedido")?.addEventListener("click", () => {
      document.getElementById("modal-pedido")?.classList.remove("hidden");
    });
    document.getElementById("btn-cancelar-modal-pedido")?.addEventListener("click", () => {
      document.getElementById("modal-pedido")?.classList.add("hidden");
    });

    waitForAuth().then(async user => {
      if (!PERFIL) await carregarUsuario();
      await carregarSelectRepresentantes();

      const prodSnap = await db.collection("produtos").get();
      const nomesUnicos = new Set();
      const listaProdutos = [];
      prodSnap.forEach(doc => {
        const nome = String(doc.data()?.nome || "").trim();
        const chave = nome.toLowerCase();
        if (!nome || nomesUnicos.has(chave)) return;
        nomesUnicos.add(chave);
        listaProdutos.push(nome);
      });
      listaProdutos.sort((a, b) => a.localeCompare(b, "pt-BR"));
      await configurarNovoPedido(user, listaProdutos);

      let query = db.collection("pedidos");
      if (PERFIL === "representante") {
        query = query.where("userId", "==", user.uid);
      } else {
        // O admin só precisa receber os pedidos do mês exibido.
        const inicioMes = new Date(
          pedidosDataAtual.getFullYear(),
          pedidosDataAtual.getMonth(),
          1
        );
        const fimMes = new Date(
          pedidosDataAtual.getFullYear(),
          pedidosDataAtual.getMonth() + 1,
          1
        );
        query = query
          .where("createdAt", ">=", inicioMes)
          .where("createdAt", "<", fimMes);
      }

      if (unsubscribePedidos) {
        unsubscribePedidos();
        unsubscribePedidos = null;
      }

      unsubscribePedidos = query.orderBy("createdAt", "desc").onSnapshot(snap => {
        lista.innerHTML = "";
        const mesSelecionado = formatarMes(pedidosDataAtual);
        mesAtualEl.textContent = mesSelecionado;

        if (snap.empty) {
          lista.innerHTML = `<p class="text-gray-500">Nenhum pedido.</p>`;
          return;
        }

        const pedidos = [];
        const clientesDisponiveis = new Set();
        const anoSelecionado = pedidosDataAtual.getFullYear();
        const mesSelecionadoIndex = pedidosDataAtual.getMonth();

        snap.forEach(doc => {
          const p = doc.data();
          if (PERFIL === "representante") {
            const autoriaCompativel = p.criadoPor
              ? p.criadoPor === user.uid
              : p.criadoPorAdmin !== true && p.userId === user.uid;
            if (!autoriaCompativel) return;
          }
          const data = dataCriacaoPedido(p);
          if (!data || Number.isNaN(data.getTime())) return;

          const mesmoMes =
            data.getFullYear() === anoSelecionado &&
            data.getMonth() === mesSelecionadoIndex;
          const mesmoStatus =
            pedidosFiltroStatus === "todos" ||
            String(p.status || "").toLowerCase() === pedidosFiltroStatus;
          if (mesmoMes && p.clienteNome) {
            clientesDisponiveis.add(p.clienteNome);
          }
          const termoCliente = normalizarNomeRepresentante(pedidosFiltroCliente);
          const mesmoCliente =
            !termoCliente ||
            normalizarNomeRepresentante(p.clienteNome) === termoCliente;
          const termoRepresentante = normalizarNomeRepresentante(pedidosFiltroRepresentante);
          const mesmoRepresentante =
            PERFIL !== "admin" ||
            !termoRepresentante ||
            normalizarNomeRepresentante(p.representanteNome).includes(termoRepresentante);

          // Mantém todos os pedidos do mês no DOM; os três filtros atuam localmente.
          if (mesmoMes) {
            pedidos.push({ id: doc.id, ...p });
          }
        });

        preencherSelectClientesPedidos(clientesDisponiveis);

        if (!pedidos.length) {
          lista.innerHTML = `<p class="text-gray-500">Nenhum pedido encontrado para os filtros selecionados.</p>`;
          return;
        }

        const header = document.createElement("div");
        header.className = "bg-gray-200 p-2 rounded font-bold";
        header.textContent = mesSelecionado;

        const container = document.createElement("div");
        container.className = "space-y-2 mt-2";
        pedidos.forEach(p => container.appendChild(montarPedidoCard(p)));

        lista.appendChild(header);
        lista.appendChild(container);
        aplicarFiltrosCardsPedidos();
      });
    });
  };

  document.querySelectorAll(".menu-item").forEach(btn => {
    btn.addEventListener("click", () => atualizarCabecalhoDashboard(btn.dataset.page));
  });
})();

