// Modelo exclusivamente de muestra: no autentica, no contacta ni persiste.
export const SAMPLE_READER = Object.freeze({name:'Lectora de ejemplo',email:'lectora@ejemplo.invalid'});
export const initialDemo = () => ({identity:'guest',marketing:false,ledger:[],pendingComment:false,notice:''});
export const points = state => state.ledger.reduce((total,item)=>total+item.points,0);
const withNotice = (state,notice) => ({...state,notice});
function credit(state,id,amount,description) {
  if (state.ledger.some(item => item.id===id)) return withNotice(state,'Este evento ya está acreditado. No suma otra vez.');
  return {...state,ledger:[...state.ledger,{id,points:amount,description}],notice:'+'+amount+' gajos de ejemplo. Los puntos reales deberán ser acreditados por el servidor.'};
}
export function transition(state, action) {
  switch(action) {
    case 'readGuest': return withNotice(state,'La lectura permanece abierta sin iniciar sesión.');
    case 'join': return state.identity==='guest'?{...state,identity:'pending',notice:'Verificación simulada. No se envió ningún correo.'}:state;
    case 'verify': return state.identity==='pending'?{...state,identity:'member',marketing:false,notice:'Cuenta ficticia verificada. El consentimiento promocional sigue desactivado.'}:state;
    case 'marketing': return state.identity==='member'?{...state,marketing:!state.marketing,notice:state.marketing?'Promociones desactivadas.':'Consentimiento opcional simulado.'}:state;
    case 'readComplete': return state.identity==='member'?credit(state,'episode:sample-01',5,'Lectura completa de episodio de ejemplo'):withNotice(state,'Puedes leer sin cuenta, pero no se acreditan gajos sin verificar.');
    case 'refresh': return withNotice(state,'Recargar o abrir la página no suma puntos.');
    case 'share': return withNotice(state,'Copiar o pulsar un enlace para compartir no suma puntos.');
    case 'comment': return state.identity==='member'&&!state.pendingComment&&!state.ledger.some(item=>item.id==='comment:sample-01')?{...state,pendingComment:true,notice:'Comentario ficticio en revisión; no gana puntos hasta ser aprobado.'}:withNotice(state,'No se acredita otro comentario de este episodio.');
    case 'moderate': return state.identity==='member'&&state.pendingComment?credit({...state,pendingComment:false},'comment:sample-01',3,'Comentario aprobado de ejemplo'):withNotice(state,'No hay comentario pendiente que aprobar.');
    case 'reset': return initialDemo();
    default: return state;
  }
}
