import { escapeHtml } from './auth.js';
import { obterIndiceAulaAtual } from './config.js';

export function dashboard() {
  const container = document.getElementById("main");
  if (container) container.innerHTML = window.renderSkeletonCards(5);
  if (window.mostrarLoader) window.mostrarLoader();

  try {
    if (!container) return;

    const user = window.user || {};
    const turnoUser = user?.turno || "manhã";
    const isAdmin = user?.role === "admin";
    const isAmbos = turnoUser === "ambos";
    const isAdminOrAmbos = isAdmin || isAmbos;

    const emprestimos = window.db?.emprestimos || [];
    const bloqueios = window.db?.bloqueios || [];
    const reports = window.db?.reports || [];
    const hojeStr = new Date().toISOString().split('T')[0];
    const agora = new Date();
    const aulaAtualIdx = obterIndiceAulaAtual(turnoUser === "ambos" ? "manhã" : turnoUser);

    // Filtra por turno/perfil
    const emprestimosFiltrados = emprestimos.filter(r => {
      if (!r || r.status === "cancelado") return false;
      if (isAdminOrAmbos) return true;
      return r.turno === turnoUser || (!r.turno && turnoUser === "manhã");
    });

    const emprestimosHoje = emprestimosFiltrados.filter(r => r.date === hojeStr);

    // MINHAS reservas (se professor)
    const minhasReservasHoje = isAdmin ? [] : emprestimosHoje.filter(r =>
      r.userId === user.id || r.userId === user.idDoc
    );

    // Agrupados por lote para não duplicar
    const agruparPorLote = (lista) => {
      const map = {};
      lista.forEach(r => {
        const bid = r.batchId || r.idDoc || r.id;
        if (!map[bid]) map[bid] = { ...r, aulas: new Set(), equipments: new Set() };
        if (r.lessons) r.lessons.forEach(l => map[bid].aulas.add(l));
        else if (r.lesson) map[bid].aulas.add(r.lesson);
        if (r.equipments) r.equipments.forEach(e => map[bid].equipments.add(e));
        else if (r.equipment) map[bid].equipments.add(r.equipment);
      });
      return Object.values(map);
    };

    const meusLotesHoje = agruparPorLote(minhasReservasHoje);
    const todosLotesHoje = agruparPorLote(emprestimosHoje);

    // Contagem de máquinas por status hoje
    let totalAlocadosHoje = 0, totalPendentesHoje = 0, totalEmUsoHoje = 0, totalDevolvidosHoje = 0;
    emprestimosHoje.forEach(r => {
      const eqs = r.equipments || (r.equipment ? [r.equipment] : []);
      const validos = eqs.filter(e => e && e !== "Pendente");
      const pendentes = eqs.filter(e => e === "Pendente").length;
      if (r.status === "retirado") totalEmUsoHoje += validos.length;
      else if (r.status === "aguardando") totalPendentesHoje += pendentes;
      else if (r.status === "devolvido") totalDevolvidosHoje += validos.length;
      totalAlocadosHoje += validos.length;
    });

    // Bloqueios de hoje
    const bloqueiosHoje = bloqueios.filter(b => b.date === hojeStr);
    const aulasBloqueadasHoje = bloqueiosHoje.filter(b => b.lesson !== "all").length;
    const diaTodoBloqueado = bloqueiosHoje.some(b => b.lesson === "all");

    // Avarias em aberto
    const avariasAbertas = reports.filter(r => r.status !== "resolvido").length;

    // Categorias para tabela (Levantamento escolar atualizado)
    const categorias = [
      { id: "M", nome: "💻 Notebooks Multilaser (M)", inventario: 69, cor: "#38bdf8" },
      { id: "SA", nome: "💻 Notebooks Samsung (SA)", inventario: 44, cor: "#0284c7" },
      { id: "PV", nome: "💻 Positivo Velho (PV)", inventario: 14, cor: "#10b981" },
      { id: "PN", nome: "💻 Positivo Novo (PN)", inventario: 11, cor: "#059669" },
      { id: "TAB", nome: "📱 Tablets (TAB)", inventario: 32, cor: "#f59e0b" }
    ];

    // === HEADER COM AÇÕES RÁPIDAS ===
    const quickActions = isAdmin ? `
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn-primary" onclick="window.nav('solicitacoes')" style="border-radius:20px; padding:8px 16px; font-size:13px;">+ Nova Reserva</button>
        <button class="btn-secondary" onclick="window.nav('ocupacao')" style="border-radius:20px; padding:8px 16px; font-size:13px;">📊 Ocupação</button>
        <button class="btn-secondary" onclick="window.nav('bloqueios')" style="border-radius:20px; padding:8px 16px; font-size:13px;">🔒 Bloqueios</button>
        <button class="btn-secondary" onclick="window.nav('avarias')" style="border-radius:20px; padding:8px 16px; font-size:13px;">🔧 Avarias</button>
      </div>
    ` : `
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn-primary" onclick="window.nav('solicitacoes')" style="border-radius:20px; padding:8px 16px; font-size:13px;">+ Nova Reserva</button>
        <button class="btn-secondary" onclick="window.nav('solicitacoes')" style="border-radius:20px; padding:8px 16px; font-size:13px;">📋 Minhas Reservas</button>
        ${avariasAbertas > 0 ? `<button class="btn-secondary" onclick="window.nav('avarias')" style="border-radius:20px; padding:8px 16px; font-size:13px; border-color:#f59e0b; color:#f59e0b;">⚠️ Reportar Avaria</button>` : ''}
      </div>
    `;

    // === ALERTAS ===
    let alertasHtml = '';
    if (diaTodoBloqueado) {
      alertasHtml += `<div class="card" style="background:rgba(239,68,68,0.1); border-color:rgba(239,68,68,0.3); padding:12px; display:flex; align-items:center; gap:10px; margin-bottom:12px;">
        <span style="font-size:18px;">🚫</span>
        <div><b>Dia todo bloqueado</b> pela administração — nenhuma reserva possível hoje.</div>
      </div>`;
    }
    if (aulasBloqueadasHoje > 0) {
      alertasHtml += `<div class="card" style="background:rgba(245,158,11,0.1); border-color:rgba(245,158,11,0.3); padding:12px; display:flex; align-items:center; gap:10px; margin-bottom:12px;">
        <span style="font-size:18px;">🔒</span>
        <div><b>${aulasBloqueadasHoje} aula(s) bloqueada(s)</b> hoje — verifique disponibilidade antes de reservar.</div>
      </div>`;
    }
    if (avariasAbertas > 0) {
      alertasHtml += `<div class="card" style="background:rgba(245,158,11,0.1); border-color:rgba(245,158,11,0.3); padding:12px; display:flex; align-items:center; gap:10px; margin-bottom:12px;">
        <span style="font-size:18px;">🔧</span>
        <div><b>${avariasAbertas} avaria(s) em aberto</b> — alguns equipamentos podem estar indisponíveis.</div>
      </div>`;
    }
    if (totalPendentesHoje > 0 && isAdmin) {
      alertasHtml += `<div class="card" style="background:rgba(56,189,248,0.1); border-color:rgba(56,189,248,0.3); padding:12px; display:flex; align-items:center; gap:10px; margin-bottom:12px;">
        <span style="font-size:18px;">📌</span>
        <div><b>${totalPendentesHoje} máquina(s) pendente(s)</b> de atribuição — <button class="btn-sm" onclick="window.nav('solicitacoes')" style="margin-left:8px;">Atribuir agora</button></div>
      </div>`;
    }

    // === MINHAS RESERVAS (PROFESSOR) ===
    let minhasReservasHtml = '';
    if (!isAdmin && meusLotesHoje.length > 0) {
      minhasReservasHtml = `
        <div class="card" style="margin-bottom: 16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <h3 style="font-size:14px;">📚 Minhas Reservas Hoje (${meusLotesHoje.length})</h3>
            <button class="btn-sm" onclick="window.nav('solicitacoes')">Ver todas</button>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${meusLotesHoje.slice(0, 3).map(lote => {
              const eqArray = Array.from(lote.equipments).filter(e => e && e !== "Pendente");
              const qtdAtribuida = eqArray.length;
              const qtdTotal = lote.qtdTotalPedida || 1;
              const status = lote.status === "retirado" ? "Em uso" : (lote.status === "aguardando" ? "Aguardando" : "Devolvido");
              const statusColor = lote.status === "retirado" ? "#10b981" : (lote.status === "aguardando" ? "#f59e0b" : "#94a3b8");
              const aulasStr = Array.from(lote.aulas).join(", ") || "—";
              return `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px; background:var(--bg-app); border-radius:10px; border:1px solid var(--border);">
                  <div style="flex:1; min-width:0;">
                    <div style="font-weight:600; font-size:14px;">${lote.tipoEquipamento === 'tablet' ? '📱' : '💻'} ${qtdAtribuida}/${qtdTotal} ${lote.tipoEquipamento === 'tablet' ? 'Tablets' : 'Notebooks'}</div>
                    <div style="font-size:11px; color:var(--text-muted);">${aulasStr}</div>
                  </div>
                  <span style="background:${statusColor}20; color:${statusColor}; padding:4px 10px; border-radius:12px; font-size:11px; font-weight:600; white-space:nowrap;">${status}</span>
                </div>
              `;
            }).join("")}
            ${meusLotesHoje.length > 3 ? `<div style="text-align:center; color:var(--text-muted); font-size:12px; padding:8px;">+ ${meusLotesHoje.length - 3} reserva(s) mais...</div>` : ''}
          </div>
        </div>
      `;
    }

    // === RESUMO DO DIA (CARDS FUNCIONAIS) ===
    const hojeCards = `
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px;">
        <div class="card" style="padding: 16px; display: flex; flex-direction: column; justify-content: space-between; border-left: 4px solid #38bdf8;">
          <div>
            <span class="muted" style="font-size: 11px; font-weight: bold;">RESERVAS HOJE</span>
            <h3 style="font-size: 26px; margin-top: 4px; color: #38bdf8;">${todosLotesHoje.length}</h3>
          </div>
          <button class="btn-sm" onclick="window.nav('solicitacoes')" style="margin-top:8px; align-self:flex-start;">Ver detalhes →</button>
        </div>

        <div class="card" style="padding: 16px; display: flex; flex-direction: column; justify-content: space-between; border-left: 4px solid #10b981;">
          <div>
            <span class="muted" style="font-size: 11px; font-weight: bold;">EM USO AGORA</span>
            <h3 style="font-size: 26px; margin-top: 4px; color: #10b981;">${totalEmUsoHoje}</h3>
          </div>
          <button class="btn-sm" onclick="window.nav('ocupacao')" style="margin-top:8px; align-self:flex-start;">Ver ocupação →</button>
        </div>

        <div class="card" style="padding: 16px; display: flex; flex-direction: column; justify-content: space-between; border-left: 4px solid #f59e0b;">
          <div>
            <span class="muted" style="font-size: 11px; font-weight: bold;">PENDENTES ATRIBUIÇÃO</span>
            <h3 style="font-size: 26px; margin-top: 4px; color: #f59e0b;">${totalPendentesHoje}</h3>
          </div>
          ${isAdmin ? `<button class="btn-sm" onclick="window.nav('solicitacoes')" style="margin-top:8px; align-self:flex-start;">Atribuir →</button>` : ''}
        </div>

        <div class="card" style="padding: 16px; display: flex; flex-direction: column; justify-content: space-between; border-left: 4px solid #8b5cf6;">
          <div>
            <span class="muted" style="font-size: 11px; font-weight: bold;">DEVOLVIDOS HOJE</span>
            <h3 style="font-size: 26px; margin-top: 4px; color: #8b5cf6;">${totalDevolvidosHoje}</h3>
          </div>
          <button class="btn-sm" onclick="window.nav('devolucoes')" style="margin-top:8px; align-self:flex-start;">Histórico →</button>
        </div>
      </div>
    `;

    // === TABELA DE UTILIZAÇÃO POR CATEGORIA ===
    const tabelaUtilizacao = `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 12px;">
          <h3 style="font-size: 14px;">📈 Disponibilidade por Categoria (Hoje)</h3>
          <span class="muted" style="font-size:11px;">Atualizado em tempo real</span>
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Modelo / Categoria</th>
                <th>Total</th>
                <th>Em Uso</th>
                <th>Pendentes</th>
                <th>Disponíveis</th>
                <th>Taxa</th>
              </tr>
            </thead>
            <tbody>
              ${categorias.map(cat => {
                let emUso = 0, pendentes = 0;
                emprestimosHoje.forEach(r => {
                  const eqList = r.equipments || (r.equipment ? [r.equipment] : []);
                  eqList.forEach(e => {
                    if (!e) return;
                    let match = false;
                    if (cat.id === "PV") match = e.startsWith("PV");
                    else if (cat.id === "PN") match = e.startsWith("PN");
                    else match = e.startsWith(cat.id);

                    if (match) {
                      if (e === "Pendente") pendentes++;
                      else emUso++;
                    }
                  });
                });
                const disponiveis = Math.max(0, cat.inventario - emUso - pendentes);
                const pct = Math.min(100, Math.round(((emUso + pendentes) / cat.inventario) * 100));
                const corBarra = pct >= 90 ? "#ef4444" : (pct >= 70 ? "#f59e0b" : "#10b981");

                return `
                  <tr>
                    <td><b>${escapeHtml(cat.nome)}</b></td>
                    <td>${cat.inventario}</td>
                    <td><b style="color:${emUso > 0 ? '#10b981' : 'inherit'}">${emUso}</b></td>
                    <td><b style="color:${pendentes > 0 ? '#f59e0b' : 'inherit'}">${pendentes}</b></td>
                    <td style="color:${disponiveis <= 5 && disponiveis > 0 ? '#f59e0b' : (disponiveis === 0 ? '#ef4444' : '#10b981')}"><b>${disponiveis}</b></td>
                    <td>
                      <div style="display:flex; align-items:center; gap:8px;">
                        <div style="flex:1; background:var(--border); border-radius:4px; height:8px; overflow:hidden; max-width:120px;">
                          <div style="width:${pct}%; background:${corBarra}; height:100%;"></div>
                        </div>
                        <small style="min-width:30px; font-weight:bold; color:${corBarra}">${pct}%</small>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // === PRÓXIMA AULA (se houver) ===
    let proximaAulaHtml = '';
    const tabelaHorarios = turnoUser === "tarde" ?
      (window.TABELAS_HORARIOS_TARDE || []) :
      (window.TABELAS_HORARIOS_MANHA || []);
    const proximaAula = tabelaHorarios[aulaAtualIdx];
    if (proximaAula) {
      const emprestimosProximaAula = emprestimosHoje.filter(r => {
        const idxs = r.lessonIndexes || (r.lessonIndex !== undefined ? [r.lessonIndex] : []);
        return idxs.includes(aulaAtualIdx);
      });
      const qtdProxima = emprestimosProximaAula.reduce((sum, r) => {
        const eqs = r.equipments || (r.equipment ? [r.equipment] : []);
        return sum + eqs.filter(e => e && e !== "Pendente").length;
      }, 0);

      proximaAulaHtml = `
        <div class="card" style="margin-bottom: 16px; border-left: 4px solid #8b5cf6;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h3 style="font-size:14px;">⏰ Próxima Aula: ${proximaAula.label} (${proximaAula.start}–${proximaAula.end})</h3>
            <span class="badge" style="background:rgba(139,92,246,0.2); color:#a78bfa;">${qtdProxima} máquina(s) agendada(s)</span>
          </div>
          ${qtdProxima > 0 ? `
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              ${emprestimosProximaAula.slice(0, 5).map(r => {
                const eqs = r.equipments || (r.equipment ? [r.equipment] : []);
                const validos = eqs.filter(e => e && e !== "Pendente");
                return `<span class="badge" style="background:rgba(56,189,248,0.15); color:#38bdf8; font-size:11px;">${escapeHtml(r.userName?.split(' ')[0] || 'Professor')}: ${validos.join(', ') || 'Pendente'}</span>`;
              }).join("")}
              ${emprestimosProximaAula.length > 5 ? `<span class="muted" style="font-size:11px;">+${emprestimosProximaAula.length - 5} mais...</span>` : ''}
            </div>
          ` : '<span class="muted" style="font-size:12px;">Nenhuma máquina agendada para esta aula.</span>'}
        </div>
      `;
    }

    // === RENDER FINAL ===
    container.innerHTML = `
      <div class="head">
        <div>
          <h2>📊 Dashboard ${isAdmin ? '(Admin)' : isAmbos ? '(Ambos)' : `(${turnoUser.toUpperCase()})`}</h2>
          <div class="muted">${hojeStr.split('-').reverse().join('/')} • ${proximaAula ? `Aula atual: ${proximaAula.label}` : 'Fora do horário de aulas'}</div>
        </div>
        ${quickActions}
      </div>

      ${alertasHtml}
      ${minhasReservasHtml}
      ${hojeCards}
      ${proximaAulaHtml}
      ${tabelaUtilizacao}
    `;
  } finally {
    if (window.esconderLoader) {
      setTimeout(() => window.esconderLoader(), 150);
    }
  }
}