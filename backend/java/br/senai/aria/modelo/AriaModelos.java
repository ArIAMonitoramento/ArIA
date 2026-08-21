// ============================================================
// ArIA – Interfaces Java POO
// ============================================================
package br.senai.aria.modelo;

// Interface para objetos que podem ser monitorados
interface IMonitoravel {
    void iniciarMonitoramento();
    void pararMonitoramento();
    boolean estaAtivo();
    String getStatusMonitoramento();
}

// Interface para objetos que emitem notificações
interface INotificavel {
    void notificarAlerta(Alerta alerta);
    String getDestinoNotificacao();
}

// ============================================================
// SUBCLASSE: GestorAmbiental (herda de Usuario)
// Acesso avançado: filtros históricos e dados comparativos
// ============================================================
class GestorAmbiental extends Usuario implements INotificavel {

    private String organizacao;
    private String cargo;

    public GestorAmbiental(int id, String nome, String email,
                           String senhaHash, String organizacao, String cargo) {
        super(id, nome, email, senhaHash);
        this.organizacao = organizacao;
        this.cargo       = cargo;
    }

    @Override
    public String getPerfil() {
        return "gestor";
    }

    /**
     * Gestor tem acesso a tudo que o usuário tem + filtros históricos e análise de tendências.
     */
    @Override
    public boolean temPermissao(String acao) {
        return switch (acao) {
            case "acessar_filtros_historicos",
                 "comparar_dados_historicos",
                 "exportar_relatorios",
                 "ver_analise_tendencias_ia" -> true;
            default -> super.temPermissao(acao); // herda permissões do Usuario
        };
    }

    /**
     * Recebe notificação de alerta (INotificavel).
     */
    @Override
    public void notificarAlerta(Alerta alerta) {
        System.out.printf("[ALERTA → %s] %s | IQA: %d | Nível: %s%n",
            getNome(), alerta.getMensagem(), alerta.getIqa(), alerta.getNivel());
    }

    @Override
    public String getDestinoNotificacao() {
        return getEmail();
    }

    // Getters
    public String getOrganizacao() { return organizacao; }
    public String getCargo()       { return cargo; }

    @Override
    public String toString() {
        return String.format(
            "GestorAmbiental[nome=%s, org=%s, cargo=%s]",
            getNome(), organizacao, cargo
        );
    }
}

// ============================================================
// SUBCLASSE: Administrador (herda de GestorAmbiental)
// Acesso total: gerencia usuários, sensores e configurações
// ============================================================
class Administrador extends GestorAmbiental {

    public Administrador(int id, String nome, String email,
                         String senhaHash, String organizacao) {
        super(id, nome, email, senhaHash, organizacao, "Administrador do Sistema");
    }

    @Override
    public String getPerfil() {
        return "admin";
    }

    /**
     * Admin tem acesso irrestrito ao sistema.
     */
    @Override
    public boolean temPermissao(String acao) {
        // Administrador pode fazer qualquer coisa
        return true;
    }

    public void gerenciarUsuario(Usuario usuario, String operacao) {
        System.out.printf("[ADMIN %s] %s → usuário: %s%n",
            getNome(), operacao.toUpperCase(), usuario.getNome());
    }

    public void configurarSistema(String chave, String valor) {
        System.out.printf("[CONFIG] %s = %s (por: %s)%n", chave, valor, getNome());
    }

    @Override
    public String toString() {
        return String.format("Administrador[nome=%s, org=%s]", getNome(), getOrganizacao());
    }
}

// ============================================================
// CLASSE: Sensor
// Representa um sensor IoT ESP32 instalado em campo
// ============================================================
class Sensor implements IMonitoravel {

    private int     id;
    private String  nome;
    private String  localizacao;
    private double  latitude;
    private double  longitude;
    private boolean ativo;
    private String  ultimaLeitura;

    // Tipos de sensores suportados
    public enum Tipo { MQ135_CO2, PMS5003_PARTICULAS, DHT22_TEMP_UMIDADE, MQ7_CO, GPS_NEO6M }

    public Sensor(int id, String nome, String localizacao, double latitude, double longitude) {
        this.id          = id;
        this.nome        = nome;
        this.localizacao = localizacao;
        this.latitude    = latitude;
        this.longitude   = longitude;
        this.ativo       = true;
    }

    @Override
    public void iniciarMonitoramento() {
        this.ativo = true;
        System.out.println("Sensor #" + id + " (" + nome + ") iniciado.");
    }

    @Override
    public void pararMonitoramento() {
        this.ativo = false;
        System.out.println("Sensor #" + id + " (" + nome + ") parado.");
    }

    @Override
    public boolean estaAtivo() { return ativo; }

    @Override
    public String getStatusMonitoramento() {
        return ativo ? "ATIVO" : "INATIVO";
    }

    public String getCoordenadas() {
        return String.format("%.4f, %.4f", latitude, longitude);
    }

    // Getters
    public int    getId()          { return id; }
    public String getNome()        { return nome; }
    public String getLocalizacao() { return localizacao; }
    public double getLatitude()    { return latitude; }
    public double getLongitude()   { return longitude; }

    // Setters
    public void setAtivo(boolean ativo)              { this.ativo = ativo; }
    public void setUltimaLeitura(String leitura)     { this.ultimaLeitura = leitura; }

    @Override
    public String toString() {
        return String.format("Sensor[id=%d, nome=%s, local=%s, status=%s]",
            id, nome, localizacao, getStatusMonitoramento());
    }
}

// ============================================================
// CLASSE: Medicao
// Representa uma leitura dos sensores em um momento específico
// ============================================================
class Medicao {

    private int    id;
    private int    sensorId;
    private double co2;         // ppm
    private double pm25;        // μg/m³
    private double pm10;        // μg/m³
    private double co;          // mg/m³
    private double temperatura; // °C
    private double umidade;     // %
    private double latitude;
    private double longitude;
    private int    iqa;         // Índice de Qualidade do Ar (calculado)
    private String criadoEm;

    // Construtor completo
    public Medicao(int sensorId, double co2, double pm25, double pm10,
                   double co, double temperatura, double umidade) {
        this.sensorId    = sensorId;
        this.co2         = co2;
        this.pm25        = pm25;
        this.pm10        = pm10;
        this.co          = co;
        this.temperatura = temperatura;
        this.umidade     = umidade;
        this.iqa         = calcularIQA();
        this.criadoEm    = java.time.LocalDateTime.now()
                            .format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"));
    }

    /**
     * Calcula o IQA com base nos poluentes (metodologia CONAMA 491/2018).
     */
    private int calcularIQA() {
        int iqaPM25 = calcularSubindice(pm25,
            new double[]{12.0, 35.4, 55.4, 150.4},
            new int[]{40, 80, 120, 200});

        int iqaPM10 = calcularSubindice(pm10,
            new double[]{54.0, 154.0, 254.0, 354.0},
            new int[]{40, 80, 120, 200});

        int iqaCO = calcularSubindice(co,
            new double[]{4.4, 9.4, 12.4, 15.4},
            new int[]{40, 80, 120, 200});

        return Math.max(Math.max(iqaPM25, iqaPM10), iqaCO);
    }

    private int calcularSubindice(double valor, double[] limites, int[] iqas) {
        for (int i = 0; i < limites.length; i++) {
            if (valor <= limites[i]) return iqas[i];
        }
        return 201;
    }

    /**
     * Retorna a classificação textual do IQA.
     */
    public String getClassificacaoIQA() {
        if (iqa <= 40)  return "Boa";
        if (iqa <= 80)  return "Moderada";
        if (iqa <= 120) return "Ruim";
        if (iqa <= 200) return "Muito Ruim";
        return "Péssima";
    }

    // Getters
    public int    getId()          { return id; }
    public int    getSensorId()    { return sensorId; }
    public double getCo2()         { return co2; }
    public double getPm25()        { return pm25; }
    public double getPm10()        { return pm10; }
    public double getCo()          { return co; }
    public double getTemperatura() { return temperatura; }
    public double getUmidade()     { return umidade; }
    public int    getIqa()         { return iqa; }
    public String getCriadoEm()    { return criadoEm; }

    @Override
    public String toString() {
        return String.format(
            "Medicao[sensor=%d | CO2=%.1fppm | PM2.5=%.1fμg/m³ | PM10=%.1fμg/m³ | " +
            "CO=%.2fmg/m³ | Temp=%.1f°C | Umid=%.0f%% | IQA=%d (%s)]",
            sensorId, co2, pm25, pm10, co, temperatura, umidade, iqa, getClassificacaoIQA()
        );
    }
}

// ============================================================
// CLASSE: Alerta
// Representa um alerta de qualidade do ar emitido pelo sistema
// ============================================================
class Alerta {

    public enum Nivel { MODERADO, RUIM, MUITO_RUIM, CRITICO }

    private int    id;
    private int    sensorId;
    private Nivel  nivel;
    private String mensagem;
    private int    iqa;
    private boolean ativo;
    private String criadoEm;

    public Alerta(int sensorId, int iqa, String mensagem) {
        this.sensorId = sensorId;
        this.iqa      = iqa;
        this.mensagem = mensagem;
        this.nivel    = determinarNivel(iqa);
        this.ativo    = true;
        this.criadoEm = java.time.LocalDateTime.now()
                         .format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"));
    }

    private Nivel determinarNivel(int iqa) {
        if (iqa > 200) return Nivel.CRITICO;
        if (iqa > 120) return Nivel.MUITO_RUIM;
        if (iqa > 80)  return Nivel.RUIM;
        return Nivel.MODERADO;
    }

    public void resolver() {
        this.ativo = false;
        System.out.println("Alerta #" + id + " marcado como resolvido.");
    }

    // Getters
    public int    getId()       { return id; }
    public int    getSensorId() { return sensorId; }
    public Nivel  getNivel()    { return nivel; }
    public String getMensagem() { return mensagem; }
    public int    getIqa()      { return iqa; }
    public boolean isAtivo()    { return ativo; }
    public String getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return String.format("Alerta[sensor=%d | IQA=%d | nível=%s | ativo=%b | msg=%s]",
            sensorId, iqa, nivel, ativo, mensagem);
    }
}

// ============================================================
// CLASSE: AnalisadorQualidade
// Serviço que analisa medições e gera alertas automaticamente
// ============================================================
class AnalisadorQualidade {

    private static final int LIMITE_MODERADO   = 41;
    private static final int LIMITE_RUIM       = 81;
    private static final int LIMITE_MUITO_RUIM = 121;

    /**
     * Analisa uma medição e retorna um Alerta se necessário.
     * @return Alerta gerado, ou null se a qualidade estiver boa.
     */
    public static Alerta analisar(Medicao medicao) {
        int iqa = medicao.getIqa();

        if (iqa < LIMITE_MODERADO) return null; // Qualidade boa, sem alerta

        String mensagem = gerarMensagemAlerta(medicao);
        return new Alerta(medicao.getSensorId(), iqa, mensagem);
    }

    private static String gerarMensagemAlerta(Medicao m) {
        int iqa = m.getIqa();
        String nivel = m.getClassificacaoIQA();

        StringBuilder sb = new StringBuilder();
        sb.append(String.format("Qualidade do ar %s (IQA=%d) no sensor #%d. ",
            nivel.toUpperCase(), iqa, m.getSensorId()));

        // Identifica o poluente principal
        if (m.getPm25() > 35.4) {
            sb.append(String.format("PM2.5=%.1fμg/m³ (acima do limite). ", m.getPm25()));
        }
        if (m.getPm10() > 154.0) {
            sb.append(String.format("PM10=%.1fμg/m³ (acima do limite). ", m.getPm10()));
        }
        if (m.getCo() > 9.4) {
            sb.append(String.format("CO=%.2fmg/m³ (acima do limite). ", m.getCo()));
        }

        // Recomendação
        if (iqa > 120) {
            sb.append("Evite atividades ao ar livre.");
        } else {
            sb.append("Atenção para grupos sensíveis.");
        }

        return sb.toString();
    }

    /**
     * Calcula a média de IQA de uma lista de medições.
     */
    public static double calcularMediaIQA(java.util.List<Medicao> medicoes) {
        return medicoes.stream()
            .mapToInt(Medicao::getIqa)
            .average()
            .orElse(0.0);
    }

    /**
     * Ponto de entrada para teste das classes Java POO.
     */
    public static void main(String[] args) {
        System.out.println("=== ArIA – Teste de Classes Java POO ===\n");

        // Cria usuários com diferentes perfis
        Usuario usuario   = new Usuario(1, "Sam Rodrigues", "sam@senai.com", "hash");
        GestorAmbiental gestor = new GestorAmbiental(2, "Juliana Cardoso", "juliana@senai.com",
                                     "hash", "SENAI Camaçari", "Gestora Ambiental");
        Administrador admin = new Administrador(3, "Camila Paranhos", "camila@senai.com",
                                  "hash", "SENAI Camaçari");

        System.out.println("Usuários criados:");
        System.out.println("  " + usuario);
        System.out.println("  " + gestor);
        System.out.println("  " + admin);

        // Testa permissões (polimorfismo)
        System.out.println("\nVerificação de permissões:");
        System.out.println("  Usuario → filtros históricos: " +
            usuario.temPermissao("acessar_filtros_historicos"));
        System.out.println("  Gestor  → filtros históricos: " +
            gestor.temPermissao("acessar_filtros_historicos"));
        System.out.println("  Admin   → gerenciar sensores: " +
            admin.temPermissao("gerenciar_sensores"));

        // Cria sensor e medição
        System.out.println("\nSensores e medições:");
        Sensor sensor = new Sensor(2, "Sensor Polo", "Polo Industrial, Camaçari/BA",
                                   -12.6650, -38.3350);
        System.out.println("  " + sensor);

        Medicao medicao = new Medicao(2, 810.2, 28.5, 55.1, 3.5, 31.0, 60.0);
        System.out.println("  " + medicao);

        // Analisa e emite alerta
        System.out.println("\nAnálise de qualidade:");
        Alerta alerta = AnalisadorQualidade.analisar(medicao);
        if (alerta != null) {
            System.out.println("  " + alerta);
            gestor.notificarAlerta(alerta);  // notifica gestor (INotificavel)
        }

        System.out.println("\n✅ Teste concluído com sucesso!");
    }
}
