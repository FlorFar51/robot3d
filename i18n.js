// Langue de l'interface : français (texte source du code) ou portugais du Brésil.
// Principe : le code garde ses textes français ; ce module traduit les nœuds texte et attributs du DOM (au chargement, puis à chaque changement de l'interface)
// à partir du dictionnaire ci-dessous. Une clé contenant {x} est un modèle : {x} capture une valeur, traduite uniquement si elle possède elle-même une entrée exacte.
// Un texte absent du dictionnaire reste en français (jamais de texte vide ni de clé affichée).
const PT = {
  // --- menu ---
  'Combat de hockey': 'Combate de hockey', 'Jouer': 'Jogar', 'Match': 'Partida', 'Joueurs': 'Jogadores', 'Robots': 'Robôs', 'Origine': 'Original', 'Équipe bleue': 'Equipe azul', 'Équipe rouge': 'Equipe vermelha', 'Équipe indigo': 'Equipe índigo', 'Équipe violette': 'Equipe violeta', 'Équipe rose': 'Equipe rosa', 'Équipe orange': 'Equipe laranja', 'Équipe jaune': 'Equipe amarela', 'Équipe verte': 'Equipe verde', 'Équipe cyan': 'Equipe ciano', 'Équipe blanche': 'Equipe branca', 'Équipe grise': 'Equipe cinza', 'Palet au centre après un but': 'Disco no centro após um gol', 'Vous seul, sans adversaire': 'Só você, sem adversário',
  'Hockey de robots et laboratoire de physique.': 'Hóquei de robôs e laboratório de física.',
  'Hockey': 'Hóquei', 'Format': 'Formato', 'Solo': 'Solo', 'Joueurs humains': 'Jogadores humanos',
  'Difficulté de l’IA': 'Dificuldade da IA', 'Palet remis au centre après un but': 'Disco volta ao centro após um gol',
  'Jouer au hockey': 'Jogar hóquei',
  'Solo : vous seul, sans adversaire (1v0). En Automatique, le joueur 1 joue au clavier A ou à la manette 1, le joueur 2 aux flèches ou à la manette 2. Les autres réglages sont dans Configuration.':
    'Solo: só você, sem adversário (1v0). Em Automático, o jogador 1 joga com o teclado A ou o controle 1, e o jogador 2 com as setas ou o controle 2. Os demais ajustes estão em Configuração.',
  'Laboratoire': 'Laboratório', 'Test manuel': 'Teste manual', 'Test IA': 'Teste de IA', 'Configuration': 'Configuração', 'Commandes': 'Comandos',
  'Tests libres, palets multiples et diagnostic physique.': 'Testes livres, vários discos e diagnóstico físico.',
  'Robot, arène et match. Les réglages s’appliquent au prochain lancement.': 'Robô, arena e partida. Os ajustes valem a partir do próximo início.',
  'Terminé': 'Concluído', 'Valeurs par défaut': 'Valores padrão', 'Exporter la config': 'Exportar a configuração',
  'Config copiée': 'Configuração copiada', 'Copie manuelle': 'Cópia manual',
  'Configure le clavier et la manette.': 'Configura o teclado e o controle.',
  'Format du match': 'Formato da partida', 'Un joueur de moins': 'Um jogador a menos', 'Un joueur de plus': 'Um jogador a mais',
  'Rechercher un réglage': 'Buscar um ajuste', 'La configuration exportée apparaîtra ici.': 'A configuração exportada aparecerá aqui.',
  'Tableau de score': 'Placar', 'Retour au menu': 'Voltar ao menu', 'Langue': 'Idioma',
  'Chargement du moteur et du robot…': 'Carregando o motor e o robô…',
  'Air': 'No ar', 'pouce': 'polegada', 'Raideur suspension': 'Rigidez da suspensão',
  'Mode solo (1v0) : joueur 1 seul, sans adversaire (1 = oui)': 'Modo solo (1v0): só o jogador 1, sem adversário (1 = sim)',
  'Joueurs humains (clavier / manettes ; le reste = IA)': 'Jogadores humanos (teclado / controles; o resto = IA)',
  'Difficulté de l’IA (1 = débutant, 10 = expert)': 'Dificuldade da IA (1 = iniciante, 10 = especialista)',
  'Durée du match (règlement : 5 min, sans périodes, temps effectif)': 'Duração da partida (regulamento: 5 min, sem períodos, tempo efetivo)',
  'Score pour gagner (0 = aucun : le règlement ne fixe que la durée)': 'Pontuação para vencer (0 = nenhuma: o regulamento só fixa a duração)',
  'Palet remis au centre après un but (1 = oui, 0 = non : il reste en place)': 'Disco volta ao centro após um gol (1 = sim, 0 = não: fica onde está)',
  'Délai remise en jeu': 'Atraso para reiniciar o jogo', 'Diamètre du palet': 'Diâmetro do disco', 'Masse du palet': 'Massa do disco', 'Couleur du palet': 'Cor do disco',
  'Rebond du palet': 'Quique do disco', 'Friction/glissement du palet': 'Atrito/deslize do disco',
  // --- joueurs et robots ---
  'Joueur {n}': 'Jogador {n}', 'Commande du joueur {n}': 'Controle do jogador {n}',
  'Robot bleu {n}': 'Robô azul {n}', 'Robot rouge {n}': 'Robô vermelho {n}', 'Robot': 'Robô',
  'Automatique': 'Automático', 'Clavier A · Z S Q D': 'Teclado A · Z S Q D', 'Clavier B · flèches': 'Teclado B · setas',
  'Manette {n} · {x}': 'Controle {n} · {x}', 'Manette {n} (non détectée)': 'Controle {n} (não detectado)',
  'Formula Hockey': 'Formula Hockey', 'Robot A': 'Robô A', 'Modèle paramétrique': 'Modelo paramétrico', 'Robot importé': 'Robô importado',
  // --- commandes ---
  'Aucune manette détectée': 'Nenhum controle detectado', 'Branche ta manette puis appuie sur un bouton.': 'Conecte seu controle e aperte um botão.',
  'Manette connectée': 'Controle conectado', 'Manette': 'Controle', 'Clavier': 'Teclado',
  'Clique sur une touche puis presse la nouvelle touche.': 'Clique em uma tecla e depois aperte a nova tecla.',
  'Avancer': 'Avançar', 'Reculer': 'Recuar', 'Tourner à gauche': 'Girar à esquerda', 'Tourner à droite': 'Girar à direita',
  'Réinitialiser': 'Redefinir', 'Caméra': 'Câmera', 'Diagnostic': 'Diagnóstico',
  'Clique sur une commande puis déplace un axe ou appuie sur un bouton.': 'Clique em um comando e mova um eixo ou aperte um botão.',
  'Avance / recul': 'Frente / ré', 'Rotation': 'Rotação', 'Axe {n}': 'Eixo {n}', 'Bouton {n}': 'Botão {n}', 'Bouton': 'Botão',
  'Inverser avance / recul': 'Inverter frente / ré', 'Inverser la rotation': 'Inverter a rotação', 'Test en direct': 'Teste ao vivo',
  'Les réglages sont sauvegardés automatiquement.': 'Os ajustes são salvos automaticamente.',
  'Réinitialiser toutes les commandes': 'Redefinir todos os comandos', 'Appuie…': 'Aperte…', 'En attente…': 'Aguardando…',
  'Appuie sur la nouvelle touche du clavier.': 'Aperte a nova tecla do teclado.',
  'Déplace l’axe dans le sens souhaité, sans toucher les autres sticks.': 'Mova o eixo no sentido desejado, sem tocar nos outros analógicos.',
  'Appuie sur le bouton de manette à affecter.': 'Aperte o botão do controle a atribuir.',
  'Commandes par défaut restaurées.': 'Comandos padrão restaurados.',
  'Axe {n} affecté. La position de repos est calibrée.': 'Eixo {n} atribuído. A posição de repouso foi calibrada.',
  '{x} affecté et sauvegardé.': '{x} atribuído e salvo.',
  // --- en jeu ---
  'Vitesse': 'Velocidade', 'Roues au sol': 'Rodas no chão', 'État': 'Estado', 'Sol': 'Solo', 'Renversé': 'Capotado', 'Oui': 'Sim', 'Non': 'Não',
  'Palets': 'Discos', 'Bleu': 'Azul', 'Rouge': 'Vermelho', '‹ Menu': '‹ Menu', 'Réglages': 'Ajustes', 'CAM': 'CÂM', 'DIAG': 'DIAG',
  'Iso': 'Iso', 'Latérale': 'Lateral', 'Derrière le but': 'Atrás do gol', 'Suivi': 'Seguimento', 'Tous les robots': 'Todos os robôs',
  'Victoire équipe bleue': 'Vitória da equipe azul', 'Victoire équipe rouge': 'Vitória da equipe vermelha',
  'Égalité : mort subite': 'Empate: morte súbita', 'Mort subite': 'Morte súbita',
  'But · équipe bleue': 'Gol · equipe azul', 'But · équipe rouge': 'Gol · equipe vermelha', 'Remise en jeu': 'Reinício de jogo',
  // --- réglages ---
  'Longueur des crochets avant': 'Comprimento dos ganchos dianteiros', 'Longueur de la base bleue': 'Comprimento da base azul', 'Largeur de la base bleue': 'Largura da base azul',
  'Diamètre des palets': 'Diâmetro dos discos', 'Nombre de palets': 'Número de discos', 'Poids du châssis': 'Peso do chassi',
  'Amortissement linéaire': 'Amortecimento linear', 'Amortissement rotation': 'Amortecimento de rotação', 'Friction du châssis': 'Atrito do chassi',
  'Amortissement de la suspension': 'Amortecimento da suspensão', 'Adhérence des roues': 'Aderência das rodas', 'Vitesse maximale': 'Velocidade máxima',
  'Accélération maximale': 'Aceleração máxima', 'Force rotation joueur': 'Força de rotação do jogador',
  'Centre de gravité hauteur (− bas, + haut)': 'Centro de gravidade, altura (− baixo, + alto)',
  'Centre de gravité avant/arrière (− arrière, + vers le nez)': 'Centro de gravidade frente/trás (− trás, + rumo ao nariz)',
  'Largeur du terrain': 'Largura do campo', 'Longueur du terrain': 'Comprimento do campo', 'Largeur des buts': 'Largura dos gols',
  'Format : robots par équipe (1 = 1v1, 2 = 2v2, 3 = 3v3)': 'Formato: robôs por equipe (1 = 1v1, 2 = 2v2, 3 = 3v3)',
  'Nez arrondi : rayon du creux': 'Nariz arredondado: raio da cavidade', 'Nez arrondi : profondeur du creux (≤ ½ palet)': 'Nariz arredondado: profundidade da cavidade (≤ ½ disco)',
  'Coins du ring : rayon (règlement : 0,12 à 0,15 m)': 'Cantos do ringue: raio (regulamento: 0,12 a 0,15 m)',
  'Caméra latérale : hauteur': 'Câmera lateral: altura', 'Caméra latérale : éloignement du ring': 'Câmera lateral: distância do ringue',
  'Caméra latérale : angle (rotation horizontale)': 'Câmera lateral: ângulo (rotação horizontal)',
  'Caméra derrière le but : hauteur': 'Câmera atrás do gol: altura', 'Caméra derrière le but : éloignement': 'Câmera atrás do gol: distância',
  'Caméra derrière le but : angle (rotation horizontale)': 'Câmera atrás do gol: ângulo (rotação horizontal)',
  'Caméra de suivi : hauteur': 'Câmera de seguimento: altura', 'Caméra de suivi : éloignement du robot': 'Câmera de seguimento: distância do robô',
  'Caméra de suivi : angle autour du robot (0 = côté crochets)': 'Câmera de seguimento: ângulo em torno do robô (0 = lado dos ganchos)',
  'Match – Hockey': 'Partida – Hóquei', 'Terrain – Hockey Micro (un seul ring, quel que soit le format)': 'Campo – Hóquei Micro (um único ringue, qualquer que seja o formato)',
  'Palet – Hockey': 'Disco – Hóquei', 'Robot Micro (454 g, 20 × 20 cm maximum)': 'Robô Micro (454 g, 20 × 20 cm no máximo)',
  'Nez arrondi (règlement §2.8.5 et 2.8.6)': 'Nariz arredondado (regulamento §2.8.5 e 2.8.6)', 'Caméra latérale – Hockey': 'Câmera lateral – Hóquei',
  'Caméra derrière le but – Hockey': 'Câmera atrás do gol – Hóquei', 'Caméra de suivi': 'Câmera de seguimento', 'Moteurs': 'Motores',
  'Suspension et roues': 'Suspensão e rodas', 'Physique': 'Física', 'Palets – laboratoire': 'Discos – laboratório',
  'creux plus profond que la moitié du palet': 'cavidade mais profunda que a metade do disco',
  'Valeurs réelles mesurées en simulation (robot Micro 454 g, 2 roues motrices) : l\'accélération annoncée n\'est jamais atteinte (régulation en vitesse + traction).':
    'Valores reais medidos na simulação (robô Micro 454 g, 2 rodas motrizes): a aceleração anunciada nunca é atingida (regulação de velocidade + tração).',
  'Valeurs réelles mesurées : accélération ≈ {a} m/s² (annoncée {b}), vitesse ≈ {c} m/s (annoncée {d})': 'Valores reais medidos: aceleração ≈ {a} m/s² (anunciada {b}), velocidade ≈ {c} m/s (anunciada {d})',
  'Hors règlement Micro : {x}': 'Fora do regulamento Micro: {x}', 'Conforme au règlement Hockey Micro (15/01/2024)': 'Conforme ao regulamento Hóquei Micro (15/01/2024)',
  // --- import du robot ---
  'Utilise ton propre robot en 3D à la place du modèle paramétrique.': 'Use seu próprio robô em 3D no lugar do modelo paramétrico.',
  'Revenir au robot paramétrique': 'Voltar ao robô paramétrico', 'Remplacer par un autre fichier': 'Trocar por outro arquivo', 'Choisir un fichier': 'Escolher um arquivo',
  'ou le glisser-déposer ici': 'ou arraste e solte aqui', 'Aperçu du robot vu de dessus': 'Prévia do robô vista de cima', 'Dimensions': 'Dimensões',
  'Unité du fichier': 'Unidade do arquivo', 'Inverser l’avant': 'Inverter a frente', 'La flèche orange de l’aperçu indique l’avant.': 'A seta laranja da prévia indica a frente.',
  'Retourner haut / bas': 'Virar de cima para baixo', 'À utiliser si le robot apparaît à l’envers.': 'Use se o robô aparecer de cabeça para baixo.',
  'Masse en grammes': 'Massa em gramas', 'Masse': 'Massa', 'Pièces': 'Peças', 'Pièces ({n})': 'Peças ({n})', 'Rôle de {x}': 'Função de {x}',
  'Utiliser ce robot': 'Usar este robô', 'Annuler': 'Cancelar', 'Robot actif': 'Robô ativo', 'Roue': 'Roda', 'Châssis': 'Chassi', 'Avant': 'Frente', 'Ignorer': 'Ignorar', 'Auto': 'Auto',
  'Aucun robot importé : le modèle paramétrique est utilisé.': 'Nenhum robô importado: o modelo paramétrico está em uso.',
  'Importer un robot': 'Importar um robô',
  'Supprimer': 'Excluir',
  'Utiliser (bleu 1)': 'Usar (azul 1)',
  'Vérifie l’aperçu puis valide.': 'Confira a prévia e confirme.',
  'Chargement impossible. Vérifie Internet puis recharge.': 'Não foi possível carregar. Verifique a conexão com a Internet e recarregue a página.',
  'Couleur de l’équipe rouge': 'Cor da equipe vermelha',
  'Couleur de l’équipe bleue': 'Cor da equipe azul',
  'Couleur personnalisée': 'Cor personalizada',
  'Garder les couleurs du fichier du robot (ex. Formula Hockey : noir, roues bleues) au lieu de la couleur d’équipe': 'Manter as cores do arquivo do robô (ex.: Formula Hockey: preto, rodas azuis) em vez da cor da equipe',
  'Lance la partie avec 0 joueur humain (réglage « Joueurs humains »).': 'Inicie a partida com 0 jogadores humanos (ajuste « Jogadores humanos »).',
  'Évaluation : hockey 1v1 uniquement.': 'Avaliação: somente hóquei 1 contra 1.',
  'Exercice « {x} » placé : robot ({a} ; {b}), palet ({c} ; {d}).': 'Exercício « {x} » posicionado: robô ({a} ; {b}), disco ({c} ; {d}).',
  // --- libellés complémentaires de l'importateur ---
  'Nom du robot': 'Nome do robô',
  'Avant &nbsp; Roue &nbsp; Châssis': 'Frente &nbsp; Roda &nbsp; Chassi',
  'Les fichiers placés dans le dossier robots/ du dépôt apparaissent automatiquement dans la liste des robots.': 'Os arquivos colocados na pasta robots/ do repositório aparecem automaticamente na lista de robôs.',
  'Fichier illisible ou format non pris en charge ({x}).': 'Arquivo ilegível ou formato não suportado ({x}).',
  'Enregistrement…': 'Salvando…',
  'Lecture de {x}…': 'Lendo {x}…',
  'Import annulé : le robot actif est conservé.': 'Importação cancelada: o robô ativo foi mantido.',
  'Import annulé.': 'Importação cancelada.',
  'Aucun robot importé : le modèle paramétrique est utilisé. Les fichiers placés dans le dossier robots/ du dépôt apparaissent automatiquement dans la liste des robots.': 'Nenhum robô importado: o modelo paramétrico está em uso. Os arquivos colocados na pasta robots/ do repositório aparecem automaticamente na lista de robôs.',
  '1 robot enregistré': '1 robô salvo',
  '{n} robots enregistrés': '{n} robôs salvos',
  // --- panneau d'évaluation ---
  'Matchs automatisés, avec 0 joueur humain (réglage « Joueurs humains »). Le candidat A joue contre l’adversaire B, côtés alternés. Avec N ≥ 20 le résultat devient fiable.': 'Partidas automatizadas, com 0 jogadores humanos (ajuste « Jogadores humanos »). O candidato A joga contra o adversário B, alternando os lados. Com N ≥ 20, o resultado se torna confiável.',
  'Candidat A': 'Candidato A',
  'Adversaire B': 'Adversário B',
  'niv. IA de base': 'nível da IA básica',
  'graine': 'semente',
  'Classer les modèles cochés': 'Classificar os modelos selecionados',
  'Chaque modèle coché en ④ joue N matchs contre l’adversaire B': 'Cada modelo selecionado em ④ joga N partidas contra o adversário B',
  'Historique': 'Histórico',
  'Classement : ajouter aussi chaque modèle avec la règle de secours (variantes « + secours », expérimental)': 'Classificação: adicionar também cada modelo com a regra de recuperação (variantes « + recuperação », experimental)',
  'Durée d’un match (s)': 'Duração de uma partida (s)',
  '300 = normal ; 120 divise le temps par 2,5 (compare les modèles avec la MÊME durée)': '300 = normal; 120 divide o tempo por 2,5 (compare os modelos com a MESMA duração)',
  'Classement : arrêt anticipé (écarte un modèle dès qu’il est clairement derrière le meilleur, après ≥ 8 matchs)': 'Classificação: encerramento antecipado (elimina um modelo quando fica claramente atrás do melhor, após ≥ 8 partidas)',
  'Aucun modèle coché à classer (cases en ④).': 'Nenhum modelo selecionado para classificar (caixas em ④).',
  'Annulé (classement partiel).': 'Cancelado (classificação parcial).',
  'Terminé.': 'Concluído.',
  'Aucun match terminé.': 'Nenhuma partida concluída.',
  'Évaluation impossible : {x}': 'Não foi possível avaliar: {x}',
  'problème': 'problema',
  'Classement impossible : {x}': 'Não foi possível classificar: {x}',
  'Supprimer cette évaluation ?': 'Excluir esta avaliação?',
  'Aucune évaluation': 'Nenhuma avaliação',
  'Exporter': 'Exportar',
  'Adversaire B : {x}': 'Adversário B: {x}',
  'Annulé (résultats partiels).': 'Cancelado (resultados parciais).',
  'Match {x}/{y}…': 'Partida {x}/{y}…',
  'Classement {x}/{y} · {z} · match {a}/{b}': 'Classificação {x}/{y} · {z} · partida {a}/{b}',
  'Erreurs d’inférence : candidat {x}, adversaire {y} ({z}) — résultats NON fiables.': 'Erros de inferência: candidato {x}, adversário {y} ({z}) — resultados NÃO confiáveis.',
  'Erreurs d’inférence (résultats NON fiables) : {x}': 'Erros de inferência (resultados NÃO confiáveis): {x}',
  'Candidats en erreur (ignorés) : {x}': 'Candidatos com erro (ignorados): {x}',
  '⛔ Le moteur ONNX a échoué (erreur « null function » du WebAssembly) : évaluation arrêtée, résultats INVALIDES. Recharge la page (Ctrl+F5) et relance ; si ça se reproduit, évalue moins de modèles à la suite.': '⛔ O mecanismo ONNX falhou (erro « null function » do WebAssembly): avaliação interrompida, resultados INVÁLIDOS. Recarregue a página (Ctrl+F5) e tente novamente; se o problema persistir, avalie menos modelos em sequência.',
  'Aucun résultat fiable': 'Nenhum resultado confiável',
  'Conforme au gabarit Micro (20 × 20 cm, 454 g)': 'Conforme ao gabarito Micro (20 × 20 cm, 454 g)',
  'Format .{x} non pris en charge': 'Formato .{x} não suportado', 'Fichier CAO illisible ou vide': 'Arquivo CAD ilegível ou vazio',
  'Aucun maillage dans le fichier': 'Nenhuma malha no arquivo', 'Lecteur STEP indisponible (réseau)': 'Leitor STEP indisponível (rede)',
  'Aucune paire de roues détectée : tout est traité comme châssis.': 'Nenhum par de rodas detectado: tudo é tratado como chassi.',
  'Aucune partie châssis': 'Nenhuma peça de chassi', 'Roues non détectées : orientation estimée sur les dimensions.': 'Rodas não detectadas: orientação estimada pelas dimensões.',
  'Avant incertain (roues au milieu) : utilise « Inverser l\'avant » si besoin.': 'Frente incerta (rodas no meio): use « Inverter a frente » se necessário.',
  '{n} roues détectées (Ø {d} mm).': '{n} rodas detectadas (Ø {d} mm).', '{n} roue détectée (Ø {d} mm).': '{n} roda detectada (Ø {d} mm).',
  '{n} roues': '{n} rodas', '{n} roue': '{n} roda', '{n} enveloppes de collision': '{n} envoltórias de colisão',
  // --- interface dynamique : commandes et retours utilisateur ---
  'Couleur d’origine': 'Cor original',
  'Réduire / agrandir': 'Recolher / expandir',
  // --- laboratoire IA ---
  'Laboratoire IA': 'Laboratório de IA',
  'Moi': 'Eu',
  '① Qui joue ?': '① Quem joga?',
  '② Enregistrer': '② Gravar',
  '③ Évaluer': '③ Avaliar',
  '④ Mes modèles': '④ Meus modelos',
  'Mode 2v2 (Phase 4) : joue normalement ; les 4 robots, le palet, le score et le chrono sont enregistrés. Avec 2 manettes, les deux robots humains servent de démonstration tactique.': 'Modo 2v2 (Fase 4): jogue normalmente; os 4 robôs, o disco, o placar e o cronômetro são gravados. Com 2 controles, os dois robôs humanos servem como demonstração tática.',
  'Mode correction : l’IA pilote ; seules les reprises de contrôle à la manette servent à entraîner. Enregistre pendant que tu joues.': 'Modo de correção: a IA controla o robô; somente as retomadas do controle pelo joystick são usadas no treinamento. Grave enquanto joga.',
  'Enregistre ce que tu fais avec la manette (démonstrations).': 'Grave o que você faz com o controle (demonstrações).',
  'Aucun robot humain à enregistrer.': 'Nenhum robô humano para gravar.',
  '■ Arrêter': '■ Parar',
  'Enregistrement… (arrêt auto en fin de match)': 'Gravando… (para automaticamente no fim da partida)',
  'Session sauvegardée.': 'Sessão salva.',
  'Match terminé : session sauvegardée.': 'Partida encerrada: sessão salva.',
  'Échec de la sauvegarde : {x}': 'Falha ao salvar: {x}',
  'Supprimer cette session ?': 'Excluir esta sessão?',
  'Aucune session': 'Nenhuma sessão',
  '0 éch.': '0 amostras',
  'Évaluation en cours…': 'Avaliação em andamento…',
  'L’IA pilote': 'A IA está controlando',
  'toi (manette)': 'você (controle)',
  'toi (manette)  ·  🔴': 'você (controle)  ·  🔴',
  'L’IA pilote ton robot. Bouge un stick ou une gâchette pour reprendre ; lâche tout 1 s (ou appuie sur Options) pour rendre la main. Enregistre en ②.': 'A IA está controlando seu robô. Mova um analógico ou gatilho para assumir o controle; solte tudo por 1 s (ou aperte Options) para devolver o controle. Grave em ②.',
  'Chargement du modèle…': 'Carregando o modelo…',
  'Modèle prêt : {x}': 'Modelo pronto: {x}',
  'Échec : {x}': 'Falha: {x}',
  'Sélectionne le .onnx ET le .json du même modèle.': 'Selecione o arquivo .onnx E o .json do mesmo modelo.',
  'Modèle « {x} » importé.': 'Modelo « {x} » importado.',
  'Import impossible : {x}': 'Não foi possível importar: {x}',
  'Aucun modèle importé.': 'Nenhum modelo importado.',
  'IA de base = l’IA d’origine du jeu. IA entraînée = un modèle appris sur tes parties (gestion en ④).': 'IA básica = a IA original do jogo. IA treinada = um modelo aprendido com suas partidas (gerenciamento em ④).',
  'Dégagement renforcé (tous les robots IA)': 'Afastamento reforçado (todos os robôs com IA)',
  'Exercice : replace ton robot dans une situation difficile (pendant la partie) pour t’entraîner ou corriger l’IA.': 'Exercício: coloque seu robô em uma situação difícil (durante a partida) para treinar ou corrigir a IA.',
  '☑ = inclus au classement (③). ★ = modèle de référence. Le nom affiché est modifiable ; le fichier d’origine n’est jamais touché.': '☑ = incluído na classificação (③). ★ = modelo de referência. O nome exibido pode ser alterado; o arquivo original nunca é modificado.',
  'Moi seul (manette)': 'Somente eu (controle)',
  '— l’IA pilote, je corrige': '— a IA controla, eu corrijo',
  'Inclure dans « Classer les modèles cochés »': 'Incluir em « Classificar os modelos selecionados »',
  'Marquer comme référence': 'Marcar como referência',
  'Retirer ce modèle du navigateur': 'Remover este modelo do navegador',
  'Retirer « {x} » du navigateur ? (le fichier exporté n’est pas touché)': 'Remover « {x} » do navegador? (o arquivo exportado não será alterado)',
  'Classement : ajouter aussi chaque modèle avec la règle de secours et avec le maintien (variantes « + secours » et « + maintien », expérimental ; triple le temps)': 'Classificação: incluir também cada modelo com a regra de recuperação e com a retenção (variantes « + recuperação » e « + retenção », experimental; triplica o tempo)',
  '— 300 = normal ; 120 divise le temps par 2,5 (compare les modèles avec la MÊME durée)': '— 300 = normal; 120 reduz o tempo em 2,5 vezes (compare os modelos com a MESMA duração)',
  'Match nul': 'Empate',
  'Victoire équipe {x}': 'Vitória da equipe {x}',
  'But · équipe {x}': 'Gol · equipe {x}',
  'Supprimer « {x} » ?': 'Excluir « {x} »?',
  '{x} : {y} partie(s) lue(s). Vérifie l’aperçu puis valide.': '{x}: {y} peça(s) lida(s). Confira a prévia e confirme.',


  // --- exercices de placement du laboratoire IA ---
  'Collé au mur': 'Encostado na parede',
  'Coincé dans un coin': 'Preso em um canto',
  'Dos au palet': 'De costas para o disco',
  'Loin du palet': 'Longe do disco',
  'Palet contre le mur': 'Disco junto à parede',
  'Pousser le palet en ligne droite': 'Empurrar o disco em linha reta',
  'Tourner à 90° vers le palet': 'Girar 90° em direção ao disco',
  'Demi-tour (palet derrière)': 'Meia-volta (disco atrás)',
  'Repérer le palet (cap au hasard)': 'Localizar o disco (orientação aleatória)',
  '● Enregistrer': '● Gravar',
  'Sessions': 'Sessões',
  '▶ Lancer': '▶ Iniciar',
  '■ Annuler': '■ Cancelar',
  'exercice inconnu : {x}': 'exercício desconhecido: {x}',

  // --- derniers libellés des panneaux IA ---
  'Mon robot': 'Meu robô',
  'Adversaire': 'Adversário',
  'Importer un modèle (.onnx + .json)': 'Importar um modelo (.onnx + .json)',
  'fichier .json inattendu': 'arquivo .json inesperado',
  'dég.renforcé': 'liberação reforçada',
  'dég.classique': 'liberação clássica',
};
const STORE = 'robotPushLabLang', ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
const EXACT = new Map(Object.entries(PT)), PAT = [];
const esc = s => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
for (const [k, v] of EXACT) if (/\{\w+\}/.test(k)) { EXACT.delete(k); PAT.push([new RegExp('^' + esc(k).replace(/\{(\w+)\}/g, '(?<$1>.+?)') + '$', 's'), v]); }

export const tr = s => {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
  if (!core || /^[\d\s.,:;+\-–/%·×≈Ø()]*$/.test(core)) return s;
  let out = EXACT.get(core);
  if (out === undefined) for (const [re, t] of PAT) { const g = re.exec(core); if (g) { out = t.replace(/\{(\w+)\}/g, (_, n) => tr(g.groups[n])); break } }
  return out === undefined ? s : m[1] + out + m[3];
};
export const detect = (langs = globalThis.navigator?.languages) => {
  try { const s = localStorage.getItem(STORE); if (s === 'fr' || s === 'pt') return s } catch {}
  for (const l of langs?.length ? langs : [globalThis.navigator?.language]) { const c = String(l || '').toLowerCase(); if (c.startsWith('pt')) return 'pt'; if (c.startsWith('fr')) return 'fr' }
  return 'fr';
};

let lang = detect();
const text = new WeakMap(), attr = new WeakMap();   // nœud/élément -> texte français d'origine et texte affiché
const obs = typeof MutationObserver === 'undefined' ? null : new MutationObserver(recs => { obs.disconnect(); for (const r of recs) { if (r.type === 'characterData') doText(r.target); else if (r.type === 'attributes') doEl(r.target, r.attributeName); else r.addedNodes.forEach(walk) } watch() });
const watch = () => obs.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

function doText(n) {
  const o = text.get(n), fr = o && n.data === o.shown ? o.fr : n.data, out = lang === 'pt' ? tr(fr) : fr;
  if (out !== n.data) n.data = out;
  if (out !== fr) text.set(n, { fr, shown: out }); else text.delete(n);
}
function doEl(el, a) {
  const v = el.getAttribute(a); if (v == null) return;
  const m = attr.get(el) || {}, o = m[a], fr = o && v === o.shown ? o.fr : v, out = lang === 'pt' ? tr(fr) : fr;
  if (out !== v) el.setAttribute(a, out);
  if (out !== fr) { m[a] = { fr, shown: out }; attr.set(el, m) } else if (o) delete m[a];
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  if (!/^(SCRIPT|STYLE)$/.test(root.tagName)) for (const a of ATTRS) doEl(root, a);
  for (const c of root.childNodes) if (!/^(SCRIPT|STYLE)$/.test(c.nodeName)) walk(c);
}
let titleFr = typeof document === 'undefined' ? '' : document.title;
function apply() {
  obs.disconnect(); document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'fr';
  document.title = lang === 'pt' ? tr(titleFr) : titleFr;
  walk(document.body); watch();
  document.querySelectorAll('#langSwitch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === lang)));
}
export function setLang(l) { lang = l; try { localStorage.setItem(STORE, l) } catch {} apply() }
export const getLang = () => lang;

function mount() {
  const box = document.createElement('div'); box.id = 'langSwitch'; box.className = 'seg'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Langue');
  for (const [l, name] of [['fr', 'FR'], ['pt', 'PT']]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.l = l; b.textContent = name; b.lang = l === 'pt' ? 'pt-BR' : 'fr'; b.title = l === 'pt' ? 'Português (Brasil)' : 'Français'; b.onclick = () => setLang(l); box.append(b) }
  document.body.append(box); apply();
}
if (typeof document !== 'undefined') { if (document.body) mount(); else addEventListener('DOMContentLoaded', mount); }
