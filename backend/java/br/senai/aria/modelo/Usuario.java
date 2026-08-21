// ============================================================
// ArIA – Modelagem Orientada a Objetos (Java)
// Hierarquia de usuários: Usuario → GestorAmbiental → Administrador
// SENAI Camaçari – Disciplina de POO
// ============================================================

package br.senai.aria.modelo;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

// ============================================================
// CLASSE BASE: Usuario
// Representa qualquer usuário do sistema ArIA
// ============================================================
public class Usuario {

    // Atributos encapsulados (private)
    private int             id;
    private String          nome;
    private String          email;
    private String          senhaHash;
    private boolean         ativo;
    private LocalDateTime   criadoEm;
    private LocalDateTime   ultimoAcesso;

    // Formatter padrão para datas
    protected static final DateTimeFormatter FORMATO_DATA =
        DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    // Construtor completo
    public Usuario(int id, String nome, String email, String senhaHash) {
        this.id         = id;
        this.nome       = nome;
        this.email      = email;
        this.senhaHash  = senhaHash;
        this.ativo      = true;
        this.criadoEm   = LocalDateTime.now();
    }

    // Construtor simplificado (sem ID, para novos cadastros)
    public Usuario(String nome, String email, String senhaHash) {
        this(0, nome, email, senhaHash);
    }

    // -------------------------------------------------------
    // MÉTODOS DE NEGÓCIO
    // -------------------------------------------------------

    /**
     * Retorna o perfil de acesso do usuário.
     * Sobrescrito pelas subclasses.
     */
    public String getPerfil() {
        return "usuario";
    }

    /**
     * Verifica se o usuário tem permissão para realizar uma ação.
     * Sobrescrito pelas subclasses com lógica mais permissiva.
     */
    public boolean temPermissao(String acao) {
        // Usuário básico pode visualizar dados e usar o chat de IA
        return switch (acao) {
            case "visualizar_dashboard",
                 "visualizar_mapa",
                 "visualizar_historico",
                 "usar_ia_chat" -> true;
            default -> false;
        };
    }

    /**
     * Registra o acesso do usuário ao sistema.
     */
    public void registrarAcesso() {
        this.ultimoAcesso = LocalDateTime.now();
        System.out.println("Acesso registrado para: " + nome + " em " +
            ultimoAcesso.format(FORMATO_DATA));
    }

    // -------------------------------------------------------
    // GETTERS E SETTERS
    // -------------------------------------------------------
    public int    getId()           { return id; }
    public String getNome()         { return nome; }
    public String getEmail()        { return email; }
    public boolean isAtivo()        { return ativo; }
    public LocalDateTime getCriadoEm()     { return criadoEm; }
    public LocalDateTime getUltimoAcesso() { return ultimoAcesso; }

    public void setNome(String nome)   { this.nome = nome; }
    public void setEmail(String email) { this.email = email; }
    public void setAtivo(boolean ativo){ this.ativo = ativo; }

    @Override
    public String toString() {
        return String.format(
            "Usuario[id=%d, nome=%s, email=%s, perfil=%s, ativo=%b]",
            id, nome, email, getPerfil(), ativo
        );
    }
}
