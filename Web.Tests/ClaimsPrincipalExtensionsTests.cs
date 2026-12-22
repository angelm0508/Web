using System.Security.Claims;
using Web.ApiClient.Autenticacion;
using Web.UI.Authorization;
using Xunit;

namespace Web.Tests
{
    public class ClaimsPrincipalExtensionsTests
    {
        private static ClaimsPrincipal Usuario(params Claim[] claims) => new(new ClaimsIdentity(claims, "Test"));

        [Fact]
        public void ElSuperusuario_NoPuedeEntrarAUnModuloFueraDelPlan()
        {
            var u = Usuario(new Claim("SuperUsuario", "S"), new Claim(AuthConstants.ClaimModulosBloqueados, "OrdenesCompra,Reportes"));

            Assert.False(u.TienePermiso("OrdenesCompra", Accion.Ver));
            Assert.False(u.TienePermiso("reportes", Accion.Ver));
            Assert.True(u.TienePermiso("Facturas", Accion.Ver));
        }

        [Fact]
        public void UnRolConPermiso_NoPuedeEntrarAUnModuloFueraDelPlan()
        {
            var u = Usuario(new Claim("perm", "OrdenesCompra:VAUE"), new Claim(AuthConstants.ClaimModulosBloqueados, "OrdenesCompra"));

            Assert.False(u.TienePermiso("OrdenesCompra", Accion.Ver));
        }

        [Fact]
        public void SinElClaim_LosPermisosSiguenIgual()
        {
            var u = Usuario(new Claim("perm", "Facturas:V"));

            Assert.True(u.TienePermiso("Facturas", Accion.Ver));
            Assert.False(u.TienePermiso("Facturas", Accion.Agregar));
            Assert.False(u.TienePermiso("Usuarios", Accion.Ver));
        }
    }
}
