package cn.jingzhi.ledger;
import java.time.*;
import java.util.List;
final class ReminderPlan {
 // The most recent applicable threshold wins, even after a reboot.
 static String reached(LocalDate due, List<Integer> offsets, LocalDateTime now, LocalTime clock) {
    LocalDate latest=null;
    for(Integer days: offsets){
       LocalDate date=due.minusDays(days);
       if(!date.atTime(clock).isAfter(now)&&(latest==null||date.isAfter(latest)))latest=date;
    }
    return latest==null?"":latest.toString();
 }
 static ZonedDateTime next(ZonedDateTime now,LocalTime clock){
    ZonedDateTime planned=now.toLocalDate().atTime(clock).atZone(now.getZone());
    if(!planned.isAfter(now))planned=now.toLocalDate().plusDays(1).atTime(clock).atZone(now.getZone());
    return planned;
 }
}
