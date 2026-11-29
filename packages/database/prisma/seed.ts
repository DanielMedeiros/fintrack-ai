import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Categorias padrão agora são provisionadas por usuário sob demanda via CategoriesService.ensureDefaults(userId).
  // Este script valida a conectividade com o banco e fica pronto para dados iniciais futuros.
  await prisma.$queryRaw`SELECT 1`;
  console.log('Seed verificado com sucesso (categorias padrão são criadas por usuário).');
}

main()
  .catch((e) => {
    console.error('Erro ao executar seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
