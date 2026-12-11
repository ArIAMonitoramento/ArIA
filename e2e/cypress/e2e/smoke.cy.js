describe('ArIA Frontend - Smoke E2E', () => {
  it('carrega dashboard sem exibir CO₂', () => {
    cy.visit('/dashboard.html');
    cy.contains('Dashboard').should('be.visible');
    cy.contains('CO₂').should('not.exist');
    cy.contains('Dióxido de Carbono').should('not.exist');
  });

  it('mantém páginas sem menção visual de CO₂', () => {
    const paginas = ['/historico.html', '/mapa.html', '/ia.html', '/sobre.html'];

    paginas.forEach((pagina) => {
      cy.visit(pagina);
      cy.contains('CO₂').should('not.exist');
      cy.contains('Dióxido de Carbono').should('not.exist');
    });
  });
});
