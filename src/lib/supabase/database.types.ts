// Gerado automaticamente pelo Supabase MCP (generate_typescript_types).
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ajustes_fechamento: {
        Row: {
          criado_em: string
          criado_por: string | null
          fechamento_id: string
          id: string
          motivo: string
          valor: number
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          fechamento_id: string
          id?: string
          motivo: string
          valor: number
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          fechamento_id?: string
          id?: string
          motivo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "ajustes_fechamento_fechamento_id_fkey"
            columns: ["fechamento_id"]
            isOneToOne: false
            referencedRelation: "fechamentos_repasse"
            referencedColumns: ["id"]
          },
        ]
      }
      alocacoes_pagamento: {
        Row: {
          cobranca_id: string
          criado_em: string
          criado_por: string | null
          id: string
          pagamento_id: string
          valor_alocado: number
        }
        Insert: {
          cobranca_id: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          pagamento_id: string
          valor_alocado: number
        }
        Update: {
          cobranca_id?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          pagamento_id?: string
          valor_alocado?: number
        }
        Relationships: [
          {
            foreignKeyName: "alocacoes_pagamento_cobranca_id_fkey"
            columns: ["cobranca_id"]
            isOneToOne: false
            referencedRelation: "cobrancas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alocacoes_pagamento_cobranca_id_fkey"
            columns: ["cobranca_id"]
            isOneToOne: false
            referencedRelation: "vw_cobrancas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alocacoes_pagamento_pagamento_id_fkey"
            columns: ["pagamento_id"]
            isOneToOne: false
            referencedRelation: "pagamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      cobrancas: {
        Row: {
          atualizado_em: string
          cancelada_em: string | null
          consulta_id: string
          criado_em: string
          id: string
          paciente_id: string
          valor: number
        }
        Insert: {
          atualizado_em?: string
          cancelada_em?: string | null
          consulta_id: string
          criado_em?: string
          id?: string
          paciente_id: string
          valor: number
        }
        Update: {
          atualizado_em?: string
          cancelada_em?: string | null
          consulta_id?: string
          criado_em?: string
          id?: string
          paciente_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cobrancas_consulta_id_fkey"
            columns: ["consulta_id"]
            isOneToOne: true
            referencedRelation: "consultas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracoes_repasse: {
        Row: {
          criado_em: string
          criado_por: string | null
          id: string
          imposto_pct: number
          taxa_cartao_pct: number
          valor_turno_default: number
          vigente_desde: string
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          imposto_pct: number
          taxa_cartao_pct: number
          valor_turno_default: number
          vigente_desde: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          imposto_pct?: number
          taxa_cartao_pct?: number
          valor_turno_default?: number
          vigente_desde?: string
        }
        Relationships: []
      }
      consultas: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cancelada_em: string | null
          concluida_em: string | null
          criado_em: string
          criado_por: string | null
          fim_em: string
          fisioterapeuta_id: string | null
          id: string
          inicio_em: string
          modalidade_repasse:
            | Database["public"]["Enums"]["modalidade_repasse"]
            | null
          observacoes: string | null
          paciente_id: string
          pacote_id: string | null
          percentual_snapshot: number | null
          preco_cobrado: number
          servico_id: string
          status: Database["public"]["Enums"]["status_consulta"]
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          concluida_em?: string | null
          criado_em?: string
          criado_por?: string | null
          fim_em: string
          fisioterapeuta_id?: string | null
          id?: string
          inicio_em: string
          modalidade_repasse?:
            | Database["public"]["Enums"]["modalidade_repasse"]
            | null
          observacoes?: string | null
          paciente_id: string
          pacote_id?: string | null
          percentual_snapshot?: number | null
          preco_cobrado: number
          servico_id: string
          status?: Database["public"]["Enums"]["status_consulta"]
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          concluida_em?: string | null
          criado_em?: string
          criado_por?: string | null
          fim_em?: string
          fisioterapeuta_id?: string | null
          id?: string
          inicio_em?: string
          modalidade_repasse?:
            | Database["public"]["Enums"]["modalidade_repasse"]
            | null
          observacoes?: string | null
          paciente_id?: string
          pacote_id?: string | null
          percentual_snapshot?: number | null
          preco_cobrado?: number
          servico_id?: string
          status?: Database["public"]["Enums"]["status_consulta"]
        }
        Relationships: [
          {
            foreignKeyName: "consultas_fisioterapeuta_id_fkey"
            columns: ["fisioterapeuta_id"]
            isOneToOne: false
            referencedRelation: "fisioterapeutas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultas_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultas_pacote_id_fkey"
            columns: ["pacote_id"]
            isOneToOne: false
            referencedRelation: "pacotes_sessao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultas_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      estornos_pagamento: {
        Row: {
          estornado_em: string
          estornado_por: string | null
          id: string
          motivo: string | null
          pagamento_id: string
        }
        Insert: {
          estornado_em?: string
          estornado_por?: string | null
          id?: string
          motivo?: string | null
          pagamento_id: string
        }
        Update: {
          estornado_em?: string
          estornado_por?: string | null
          id?: string
          motivo?: string | null
          pagamento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estornos_pagamento_pagamento_id_fkey"
            columns: ["pagamento_id"]
            isOneToOne: true
            referencedRelation: "pagamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_auditoria_acesso: {
        Row: {
          id: string
          metadados: Json
          ocorrido_em: string
          tipo_evento: Database["public"]["Enums"]["tipo_evento_auditoria_acesso"]
          usuario_id: string | null
        }
        Insert: {
          id?: string
          metadados?: Json
          ocorrido_em?: string
          tipo_evento: Database["public"]["Enums"]["tipo_evento_auditoria_acesso"]
          usuario_id?: string | null
        }
        Update: {
          id?: string
          metadados?: Json
          ocorrido_em?: string
          tipo_evento?: Database["public"]["Enums"]["tipo_evento_auditoria_acesso"]
          usuario_id?: string | null
        }
        Relationships: []
      }
      eventos_leitura_prontuario: {
        Row: {
          id: string
          leitor_id: string | null
          lido_em: string
          prontuario_id: string
        }
        Insert: {
          id?: string
          leitor_id?: string | null
          lido_em?: string
          prontuario_id: string
        }
        Update: {
          id?: string
          leitor_id?: string | null
          lido_em?: string
          prontuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eventos_leitura_prontuario_prontuario_id_fkey"
            columns: ["prontuario_id"]
            isOneToOne: false
            referencedRelation: "prontuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      evolucoes: {
        Row: {
          atualizado_em: string
          autor_id: string | null
          consulta_id: string
          corpo: string
          criado_em: string
          id: string
          motivo_remocao: string | null
          removido_em: string | null
          removido_por: string | null
        }
        Insert: {
          atualizado_em?: string
          autor_id?: string | null
          consulta_id: string
          corpo?: string
          criado_em?: string
          id?: string
          motivo_remocao?: string | null
          removido_em?: string | null
          removido_por?: string | null
        }
        Update: {
          atualizado_em?: string
          autor_id?: string | null
          consulta_id?: string
          corpo?: string
          criado_em?: string
          id?: string
          motivo_remocao?: string | null
          removido_em?: string | null
          removido_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "evolucoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "fisioterapeutas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evolucoes_consulta_id_fkey"
            columns: ["consulta_id"]
            isOneToOne: true
            referencedRelation: "consultas"
            referencedColumns: ["id"]
          },
        ]
      }
      fechamentos_repasse: {
        Row: {
          ano: number
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          fechado_em: string | null
          fechado_por: string | null
          fisioterapeuta_id: string
          id: string
          mes: number
          status: Database["public"]["Enums"]["status_fechamento"]
          total_bruto: number
          total_descontos: number
          total_liquido: number
        }
        Insert: {
          ano: number
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          fechado_em?: string | null
          fechado_por?: string | null
          fisioterapeuta_id: string
          id?: string
          mes: number
          status?: Database["public"]["Enums"]["status_fechamento"]
          total_bruto?: number
          total_descontos?: number
          total_liquido?: number
        }
        Update: {
          ano?: number
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          fechado_em?: string | null
          fechado_por?: string | null
          fisioterapeuta_id?: string
          id?: string
          mes?: number
          status?: Database["public"]["Enums"]["status_fechamento"]
          total_bruto?: number
          total_descontos?: number
          total_liquido?: number
        }
        Relationships: [
          {
            foreignKeyName: "fechamentos_repasse_fisioterapeuta_id_fkey"
            columns: ["fisioterapeuta_id"]
            isOneToOne: false
            referencedRelation: "fisioterapeutas"
            referencedColumns: ["id"]
          },
        ]
      }
      fisioterapeutas: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          email: string | null
          id: string
          nome_completo: string
          percentual_consulta: number
          registro_profissional: string | null
          telefone: string | null
          user_id: string | null
          valor_turno: number
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          id?: string
          nome_completo: string
          percentual_consulta?: number
          registro_profissional?: string | null
          telefone?: string | null
          user_id?: string | null
          valor_turno?: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          id?: string
          nome_completo?: string
          percentual_consulta?: number
          registro_profissional?: string | null
          telefone?: string | null
          user_id?: string | null
          valor_turno?: number
        }
        Relationships: []
      }
      historico_mudancas_consulta: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          consulta_id: string
          fim_anterior: string | null
          fim_novo: string | null
          fisioterapeuta_anterior: string | null
          fisioterapeuta_novo: string | null
          id: string
          inicio_anterior: string | null
          inicio_novo: string | null
          motivo: string | null
          status_anterior: Database["public"]["Enums"]["status_consulta"] | null
          status_novo: Database["public"]["Enums"]["status_consulta"] | null
          tipo_mudanca: Database["public"]["Enums"]["tipo_mudanca_consulta"]
        }
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          consulta_id: string
          fim_anterior?: string | null
          fim_novo?: string | null
          fisioterapeuta_anterior?: string | null
          fisioterapeuta_novo?: string | null
          id?: string
          inicio_anterior?: string | null
          inicio_novo?: string | null
          motivo?: string | null
          status_anterior?:
            | Database["public"]["Enums"]["status_consulta"]
            | null
          status_novo?: Database["public"]["Enums"]["status_consulta"] | null
          tipo_mudanca: Database["public"]["Enums"]["tipo_mudanca_consulta"]
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          consulta_id?: string
          fim_anterior?: string | null
          fim_novo?: string | null
          fisioterapeuta_anterior?: string | null
          fisioterapeuta_novo?: string | null
          id?: string
          inicio_anterior?: string | null
          inicio_novo?: string | null
          motivo?: string | null
          status_anterior?:
            | Database["public"]["Enums"]["status_consulta"]
            | null
          status_novo?: Database["public"]["Enums"]["status_consulta"] | null
          tipo_mudanca?: Database["public"]["Enums"]["tipo_mudanca_consulta"]
        }
        Relationships: [
          {
            foreignKeyName: "historico_mudancas_consulta_consulta_id_fkey"
            columns: ["consulta_id"]
            isOneToOne: false
            referencedRelation: "consultas"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_mudancas_evolucao: {
        Row: {
          acao: string
          alterado_em: string
          autor_id: string | null
          corpo_anterior: string | null
          evolucao_id: string
          id: string
        }
        Insert: {
          acao: string
          alterado_em?: string
          autor_id?: string | null
          corpo_anterior?: string | null
          evolucao_id: string
          id?: string
        }
        Update: {
          acao?: string
          alterado_em?: string
          autor_id?: string | null
          corpo_anterior?: string | null
          evolucao_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_mudancas_evolucao_evolucao_id_fkey"
            columns: ["evolucao_id"]
            isOneToOne: false
            referencedRelation: "evolucoes"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_mudancas_financeiro: {
        Row: {
          ator_id: string | null
          criado_em: string
          entidade: string
          entidade_id: string
          id: string
          metadata: Json | null
          tipo_mudanca: string
        }
        Insert: {
          ator_id?: string | null
          criado_em?: string
          entidade: string
          entidade_id: string
          id?: string
          metadata?: Json | null
          tipo_mudanca: string
        }
        Update: {
          ator_id?: string | null
          criado_em?: string
          entidade?: string
          entidade_id?: string
          id?: string
          metadata?: Json | null
          tipo_mudanca?: string
        }
        Relationships: []
      }
      historico_mudancas_prontuario: {
        Row: {
          alterado_em: string
          autor_id: string | null
          corpo_anterior: string
          id: string
          prontuario_id: string
        }
        Insert: {
          alterado_em?: string
          autor_id?: string | null
          corpo_anterior: string
          id?: string
          prontuario_id: string
        }
        Update: {
          alterado_em?: string
          autor_id?: string | null
          corpo_anterior?: string
          id?: string
          prontuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_mudancas_prontuario_prontuario_id_fkey"
            columns: ["prontuario_id"]
            isOneToOne: false
            referencedRelation: "prontuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_mudancas_turno: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          dados: Json
          id: string
          tipo_mudanca: Database["public"]["Enums"]["tipo_mudanca_turno"]
          turno_id: string
        }
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          dados: Json
          id?: string
          tipo_mudanca: Database["public"]["Enums"]["tipo_mudanca_turno"]
          turno_id: string
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          dados?: Json
          id?: string
          tipo_mudanca?: Database["public"]["Enums"]["tipo_mudanca_turno"]
          turno_id?: string
        }
        Relationships: []
      }
      idempotencia_mutacoes: {
        Row: {
          chave: string
          criado_em: string
          resultado: Json
          usuario_id: string
        }
        Insert: {
          chave: string
          criado_em?: string
          resultado: Json
          usuario_id: string
        }
        Update: {
          chave?: string
          criado_em?: string
          resultado?: Json
          usuario_id?: string
        }
        Relationships: []
      }
      itens_repasse: {
        Row: {
          criado_em: string
          fechamento_id: string
          id: string
          imposto_pct_snap: number | null
          origem_consulta_id: string | null
          origem_turno_id: string | null
          percentual_master_snap: number | null
          taxa_cartao_pct_snap: number | null
          tipo: Database["public"]["Enums"]["tipo_item_repasse"]
          valor_bruto: number
          valor_liquido: number
        }
        Insert: {
          criado_em?: string
          fechamento_id: string
          id?: string
          imposto_pct_snap?: number | null
          origem_consulta_id?: string | null
          origem_turno_id?: string | null
          percentual_master_snap?: number | null
          taxa_cartao_pct_snap?: number | null
          tipo: Database["public"]["Enums"]["tipo_item_repasse"]
          valor_bruto: number
          valor_liquido: number
        }
        Update: {
          criado_em?: string
          fechamento_id?: string
          id?: string
          imposto_pct_snap?: number | null
          origem_consulta_id?: string | null
          origem_turno_id?: string | null
          percentual_master_snap?: number | null
          taxa_cartao_pct_snap?: number | null
          tipo?: Database["public"]["Enums"]["tipo_item_repasse"]
          valor_bruto?: number
          valor_liquido?: number
        }
        Relationships: [
          {
            foreignKeyName: "itens_repasse_fechamento_id_fkey"
            columns: ["fechamento_id"]
            isOneToOne: false
            referencedRelation: "fechamentos_repasse"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_repasse_origem_consulta_id_fkey"
            columns: ["origem_consulta_id"]
            isOneToOne: false
            referencedRelation: "consultas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_repasse_origem_turno_id_fkey"
            columns: ["origem_turno_id"]
            isOneToOne: false
            referencedRelation: "turnos_escala"
            referencedColumns: ["id"]
          },
        ]
      }
      pacientes: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          cpf: string | null
          criado_em: string
          criado_por: string | null
          data_nascimento: string | null
          email: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_complemento: string | null
          endereco_logradouro: string | null
          endereco_numero: string | null
          endereco_uf: string | null
          fisioterapeuta_master_id: string | null
          id: string
          nome_completo: string
          nome_responsavel: string | null
          observacoes: string | null
          percentual_master: number
          telefone: string
          telefone_responsavel: string | null
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cpf?: string | null
          criado_em?: string
          criado_por?: string | null
          data_nascimento?: string | null
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_logradouro?: string | null
          endereco_numero?: string | null
          endereco_uf?: string | null
          fisioterapeuta_master_id?: string | null
          id?: string
          nome_completo: string
          nome_responsavel?: string | null
          observacoes?: string | null
          percentual_master?: number
          telefone: string
          telefone_responsavel?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cpf?: string | null
          criado_em?: string
          criado_por?: string | null
          data_nascimento?: string | null
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_logradouro?: string | null
          endereco_numero?: string | null
          endereco_uf?: string | null
          fisioterapeuta_master_id?: string | null
          id?: string
          nome_completo?: string
          nome_responsavel?: string | null
          observacoes?: string | null
          percentual_master?: number
          telefone?: string
          telefone_responsavel?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pacientes_fisioterapeuta_master_id_fkey"
            columns: ["fisioterapeuta_master_id"]
            isOneToOne: false
            referencedRelation: "fisioterapeutas"
            referencedColumns: ["id"]
          },
        ]
      }
      pacotes_sessao: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          fisioterapeuta_id: string | null
          id: string
          observacao: string | null
          paciente_id: string
          preco_por_sessao: number
          quantidade_total: number
          servico_id: string
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          fisioterapeuta_id?: string | null
          id?: string
          observacao?: string | null
          paciente_id: string
          preco_por_sessao: number
          quantidade_total: number
          servico_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          fisioterapeuta_id?: string | null
          id?: string
          observacao?: string | null
          paciente_id?: string
          preco_por_sessao?: number
          quantidade_total?: number
          servico_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pacotes_sessao_fisioterapeuta_id_fkey"
            columns: ["fisioterapeuta_id"]
            isOneToOne: false
            referencedRelation: "fisioterapeutas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pacotes_sessao_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pacotes_sessao_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      pagamentos: {
        Row: {
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          id: string
          meio: Database["public"]["Enums"]["meio_pagamento"]
          observacao: string | null
          paciente_id: string
          recebido_em: string
          status: Database["public"]["Enums"]["status_pagamento"]
          valor_total: number
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          meio: Database["public"]["Enums"]["meio_pagamento"]
          observacao?: string | null
          paciente_id: string
          recebido_em: string
          status?: Database["public"]["Enums"]["status_pagamento"]
          valor_total: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          meio?: Database["public"]["Enums"]["meio_pagamento"]
          observacao?: string | null
          paciente_id?: string
          recebido_em?: string
          status?: Database["public"]["Enums"]["status_pagamento"]
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
        ]
      }
      prontuarios: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          corpo: string
          criado_em: string
          id: string
          paciente_id: string
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          corpo?: string
          criado_em?: string
          id?: string
          paciente_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          corpo?: string
          criado_em?: string
          id?: string
          paciente_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prontuarios_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: true
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
        ]
      }
      servicos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          descricao: string | null
          duracao_minutos: number
          id: string
          nome: string
          preco: number
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          descricao?: string | null
          duracao_minutos: number
          id?: string
          nome: string
          preco: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          descricao?: string | null
          duracao_minutos?: number
          id?: string
          nome?: string
          preco?: number
        }
        Relationships: []
      }
      turnos_escala: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          data: string
          fisioterapeuta_id: string
          id: string
          turno: Database["public"]["Enums"]["turno"]
          valor_turno_snapshot: number
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          fisioterapeuta_id: string
          id?: string
          turno: Database["public"]["Enums"]["turno"]
          valor_turno_snapshot: number
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          fisioterapeuta_id?: string
          id?: string
          turno?: Database["public"]["Enums"]["turno"]
          valor_turno_snapshot?: number
        }
        Relationships: [
          {
            foreignKeyName: "turnos_escala_fisioterapeuta_id_fkey"
            columns: ["fisioterapeuta_id"]
            isOneToOne: false
            referencedRelation: "fisioterapeutas"
            referencedColumns: ["id"]
          },
        ]
      }
      usuarios_papeis: {
        Row: {
          concedido_em: string
          concedido_por: string | null
          papel: Database["public"]["Enums"]["papel_usuario"]
          usuario_id: string
        }
        Insert: {
          concedido_em?: string
          concedido_por?: string | null
          papel: Database["public"]["Enums"]["papel_usuario"]
          usuario_id: string
        }
        Update: {
          concedido_em?: string
          concedido_por?: string | null
          papel?: Database["public"]["Enums"]["papel_usuario"]
          usuario_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      vw_cobrancas: {
        Row: {
          atualizado_em: string | null
          cancelada_em: string | null
          consulta_id: string | null
          criado_em: string | null
          id: string | null
          paciente_id: string | null
          status: Database["public"]["Enums"]["status_cobranca"] | null
          valor: number | null
          valor_alocado: number | null
        }
        Insert: {
          atualizado_em?: string | null
          cancelada_em?: string | null
          consulta_id?: string | null
          criado_em?: string | null
          id?: string | null
          paciente_id?: string | null
          status?: never
          valor?: number | null
          valor_alocado?: never
        }
        Update: {
          atualizado_em?: string | null
          cancelada_em?: string | null
          consulta_id?: string | null
          criado_em?: string | null
          id?: string | null
          paciente_id?: string | null
          status?: never
          valor?: number | null
          valor_alocado?: never
        }
        Relationships: [
          {
            foreignKeyName: "cobrancas_consulta_id_fkey"
            columns: ["consulta_id"]
            isOneToOne: true
            referencedRelation: "consultas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      calcular_fechamento_repasse: {
        Args: { p_ano: number; p_fisio: string; p_mes: number }
        Returns: string
      }
      copiar_turnos_semana: {
        Args: { p_semana_destino: string; p_semana_origem: string }
        Returns: number
      }
      criar_consulta_com_paciente_novo: {
        Args: { p_dados_consulta: Json; p_dados_paciente: Json }
        Returns: {
          atualizado_em: string
          atualizado_por: string | null
          cancelada_em: string | null
          concluida_em: string | null
          criado_em: string
          criado_por: string | null
          fim_em: string
          fisioterapeuta_id: string | null
          id: string
          inicio_em: string
          modalidade_repasse:
            | Database["public"]["Enums"]["modalidade_repasse"]
            | null
          observacoes: string | null
          paciente_id: string
          pacote_id: string | null
          percentual_snapshot: number | null
          preco_cobrado: number
          servico_id: string
          status: Database["public"]["Enums"]["status_consulta"]
        }
        SetofOptions: {
          from: "*"
          to: "consultas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      criar_pacote_com_sessoes: {
        Args: {
          p_criado_por: string
          p_fisioterapeuta_id: string
          p_observacao: string
          p_paciente_id: string
          p_preco_por_sessao: number
          p_quantidade_total: number
          p_servico_id: string
          p_sessoes: Json
        }
        Returns: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          fisioterapeuta_id: string | null
          id: string
          observacao: string | null
          paciente_id: string
          preco_por_sessao: number
          quantidade_total: number
          servico_id: string
        }
        SetofOptions: {
          from: "*"
          to: "pacotes_sessao"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fechar_fechamento_repasse: {
        Args: { p_fechamento_id: string }
        Returns: undefined
      }
      fisioterapeuta_do_usuario_atual: { Args: never; Returns: string }
      status_da_cobranca: {
        Args: { p_cobranca_id: string }
        Returns: Database["public"]["Enums"]["status_cobranca"]
      }
      tem_papel: {
        Args: { verificar_papel: Database["public"]["Enums"]["papel_usuario"] }
        Returns: boolean
      }
      turno_do_horario: {
        Args: { h: string }
        Returns: Database["public"]["Enums"]["turno"]
      }
    }
    Enums: {
      meio_pagamento: "pix" | "cartao"
      modalidade_repasse: "turno" | "percentual"
      papel_usuario: "recepcao" | "fisioterapeuta" | "gestor" | "admin_tecnico"
      status_cobranca: "aberta" | "parcial" | "quitada" | "cancelada"
      status_consulta:
        | "agendada"
        | "confirmada"
        | "concluida"
        | "cancelada"
        | "falta"
      status_fechamento: "aberto" | "fechado"
      status_pagamento: "ativo" | "estornado"
      tipo_evento_auditoria_acesso:
        | "login.sucesso"
        | "login.falha"
        | "logout"
        | "acesso.negado"
      tipo_item_repasse: "turno" | "percentual"
      tipo_mudanca_consulta:
        | "criacao"
        | "status"
        | "remarcacao"
        | "atribuicao_fisio"
        | "modalidade_repasse"
      tipo_mudanca_turno: "criacao" | "exclusao"
      turno: "manha" | "tarde" | "noite"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      meio_pagamento: ["pix", "cartao"],
      modalidade_repasse: ["turno", "percentual"],
      papel_usuario: ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
      status_cobranca: ["aberta", "parcial", "quitada", "cancelada"],
      status_consulta: [
        "agendada",
        "confirmada",
        "concluida",
        "cancelada",
        "falta",
      ],
      status_fechamento: ["aberto", "fechado"],
      status_pagamento: ["ativo", "estornado"],
      tipo_evento_auditoria_acesso: [
        "login.sucesso",
        "login.falha",
        "logout",
        "acesso.negado",
      ],
      tipo_item_repasse: ["turno", "percentual"],
      tipo_mudanca_consulta: [
        "criacao",
        "status",
        "remarcacao",
        "atribuicao_fisio",
        "modalidade_repasse",
      ],
      tipo_mudanca_turno: ["criacao", "exclusao"],
      turno: ["manha", "tarde", "noite"],
    },
  },
} as const
